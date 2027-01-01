import {z} from 'zod'

import {
    canonicalBlock,
    readBlock,
    parseAggregateConfiguration,
    readBearings,
    type AggregateConfiguration,
} from '@/entities/aggregate'
import {ApiResponseError, apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {blockPictureEdits, withoutBlockPictures} from '../utils/block-pictures'
import {sameConfiguration} from '../utils/configuration'
import {canonicalBearings, nestedItems} from '../utils/nested-elements'
import {fulcrumRenumber} from '../utils/renumber-fulcrums'
import {assignmentCards, assignmentGraphVersion, withAssignments} from './assignment-cards'
import {verifyCatalogSelection} from './catalog-readback'
import {fulcrumApi} from './fulcrum-api'
import {saveFulcrumRenumber} from './fulcrum-renumber'
import {syncMasterShaft} from './master-shaft'
import {
    AggregateConflictError,
    AggregateReloadRequiredError,
    assignmentRefusal,
    isAggregateSessionError,
    reusedFulcrumNumber,
} from './save-errors'
import {prepareShaftRemoval, shaftRemoval, verifyRemovalMaster} from './shaft-removal'
import {verifyShaftRemoval} from './shaft-removal-readback'

export type AggregateDraft = AggregateConfiguration

function collectionChanged(original: unknown, current: unknown, draft: unknown, label: string) {
    if (sameConfiguration(original, draft) || sameConfiguration(current, draft)) return false
    if (!sameConfiguration(original, current))
        throw new AggregateConflictError(`${label} изменились на сервере.`)
    return true
}

/** Сохраняет принадлежность назначений блоку и задаёт активность новых карточек. */
export function prepareAssignments(current: unknown, draft: unknown) {
    if (!Array.isArray(draft)) throw Error('Не удалось прочитать назначения дефектов.')
    const previous = new Map(nestedItems(current).map((row) => [row.id, row]))
    return draft.map((value: unknown) => {
        if (!value || typeof value !== 'object' || !('id' in value) || typeof value.id !== 'string')
            return value
        const item = value as Record<string, unknown>
        const before = previous.get(value.id)
        if (!before) {
            const refs = item.fulcrumIds
            return (item.selectedProcessorSourceId ||
                (item.diag_state_id && Array.isArray(refs) && refs.length)) &&
                item.is_active === undefined
                ? {...item, is_active: true}
                : item
        }
        if (!before.block && item.block && (before.diag_state_id || before.nativeWorkingDsId))
            throw Error('Не удалось подтвердить, какому блоку принадлежит дефект.')
        return item
    })
}

const topologyRefusals: Readonly<Record<string, string>> = {
    SHAFT_REMOVAL_COMPOSITION_MISMATCH:
        'Проверьте состав блоков, валов, опор и связанных элементов. Изменения не записаны.',
    SHAFT_REMOVAL_NUMBER_REUSED: reusedFulcrumNumber,
    SHAFT_REMOVAL_READBACK_MISMATCH: 'При проверке состава сервер отменил удаление.',
    AGGREGATE_MASTER_SHAFT_UNRESOLVED: 'Не удалось определить задающий вал. Изменения не записаны.',
    FULCRUM_EXISTING_ID_REMOVAL_REQUIRES_DEPENDENCY_AUDIT:
        'Сервер отклонил удаление опор. В базе осталась прежняя конфигурация. Вернитесь в редактор агрегата, чтобы исправить или отменить правки.',
    FULCRUM_BLOCK_ID_REMOVAL_REQUIRES_DEPENDENCY_AUDIT:
        'Сервер не подтвердил состав удаляемого блока. В базе осталась прежняя конфигурация. Вернитесь в редактор агрегата, чтобы исправить или отменить правки.',
    FULCRUM_EXISTING_BLOCK_MOVE_REQUIRES_DEPENDENCY_AUDIT:
        'Перенос сохранённой опоры в другой блок пока недоступен.',
    FULCRUM_RENUMBER_REQUIRES_ATOMIC_OPERATION:
        'Для перенумерации сохранённых опор нужна отдельная операция.',
    FULCRUM_BLOCK_FIRST_RENUMBER_REQUIRES_ATOMIC_OPERATION:
        'Для изменения первого номера опоры блока нужна отдельная операция.',
}

/** Получен ответ по заданному ID, но активной записи в нём нет. */
export class AggregateUnavailableError extends Error {}

export const aggregateDraftApi = {
    parse(rows: unknown, id: number) {
        return withAssignments(parseAggregateConfiguration(rows, id))
    },
    async read(id: number, forBlockCopy = false): Promise<unknown[]> {
        if (!Number.isSafeInteger(id) || id <= 0) throw Error('Некорректный ID агрегата')
        const rows = await diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.getList,
                where: `id = ${id}`,
                ...(forBlockCopy && {data: {blockCopySnapshot: true}}),
            },
            (value) => value,
        )
        const list = z
            .union([
                z.array(z.unknown()),
                z.object({rows: z.array(z.unknown())}),
                z.object({data: z.array(z.unknown())}),
            ])
            .parse(rows)
        const entries = Array.isArray(list) ? list : 'rows' in list ? list.rows : list.data
        const selected = entries.filter(
            (entry) => entry && typeof entry === 'object' && 'id' in entry && entry.id === id,
        )
        const row = selected[0]
        if (
            !entries.length ||
            (row &&
                typeof row === 'object' &&
                'deleted_at' in row &&
                typeof row.deleted_at === 'string' &&
                row.deleted_at)
        )
            throw new AggregateUnavailableError('Агрегат удалён или недоступен.')
        return [this.parse(selected, id)]
    },
    async save(
        original: AggregateDraft,
        draft: AggregateDraft,
        blockCopy?: {
            sourceUnitId: number
            sourceBlockId: string
            targetBlockId: string
            expectedSourceSnapshot: string
        },
        isCurrent: () => boolean = () => true,
    ) {
        if (!isCurrent()) throw Error('Сессия завершена.')
        original = {...original, blocks: original.blocks.map(readBlock)}
        draft = {...draft, blocks: draft.blocks.map(canonicalBlock)}
        const renumber = fulcrumRenumber(original, draft)
        // При удалении состав и неизменность номеров оставшихся опор проверяет сервер удаления.
        if (renumber && !shaftRemoval(original, draft))
            return saveFulcrumRenumber(
                original,
                draft,
                renumber,
                async () => this.parse(await this.read(original.id), original.id),
                isCurrent,
            )
        const current = this.parse(await this.read(original.id), original.id)
        if (!isCurrent()) throw Error('Сессия завершена.')
        const edits = blockPictureEdits(original, draft)
        const draftCards = assignmentCards(draft.possible_defects)
        const defectsChanged = collectionChanged(
            assignmentCards(original.possible_defects),
            current.possible_defects,
            draftCards,
            'Назначения дефектов',
        )
        const draftBearings = readBearings(draft.bearings)
        const bearingsChanged = collectionChanged(
            readBearings(original.bearings),
            current.bearings,
            draftBearings,
            'Подшипники',
        )
        const bearings = bearingsChanged ? canonicalBearings(draftBearings) : undefined
        // Запрос сохраняет весь состав, даже если на схеме открыта одна опора или вал.
        // Восстановленный черновик не должен отменять более поздние изменения другой детали.
        for (const key of [
            'blocks',
            'shafts',
            'fulcrums',
            'transmissions',
            'supplements',
        ] as const) {
            if (sameConfiguration(original[key], current[key])) continue
            if (blockCopy)
                throw new AggregateConflictError(
                    'Состав агрегата изменился на сервере. Повторите вставку.',
                )
            if (sameConfiguration(current[key], draft[key])) continue
            if (
                (defectsChanged || bearingsChanged) &&
                (key === 'blocks' || key === 'shafts' || key === 'fulcrums')
            )
                throw new AggregateConflictError('Блоки, валы или опоры изменились на сервере.')
            throw new AggregateConflictError(
                'Состав агрегата изменился на сервере. Откройте свойства повторно.',
            )
        }
        const defects = defectsChanged
            ? blockCopy
                ? draftCards
                : prepareAssignments(current.possible_defects, draftCards)
            : undefined
        const expectedGraphSha256 = defectsChanged
            ? (assignmentGraphVersion(original) ?? assignmentGraphVersion(draft))
            : undefined
        try {
            await fulcrumApi.prepare(draft)
        } catch (error) {
            if (error instanceof Error && error.message.includes('AGGREGATE_DRAFT_'))
                throw Error(
                    'Не удалось подготовить опоры. Проверьте их номера и связи с валами и блоками.',
                    {cause: error},
                )
            throw error
        }
        if (!isCurrent()) throw Error('Сессия завершена.')
        const removal = await prepareShaftRemoval(original, draft, async () =>
            this.parse(await this.read(original.id), original.id),
        )
        if (!isCurrent()) throw Error('Сессия завершена.')
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.unit,
                    method: apiMethods.update,
                    data: {
                        id: draft.id,
                        ...(blockCopy ? {blockCopy} : {}),
                        ...(removal ? {shaftRemoval: removal.request} : {}),
                        ...(draft.name !== original.name ? {name: draft.name} : {}),
                        blocks: withoutBlockPictures(draft.blocks),
                        ...(edits.length ? {blockPictureEdits: edits} : {}),
                        shafts: draft.shafts,
                        fulcrums: draft.fulcrums,
                        transmissions: JSON.stringify(draft.transmissions),
                        ...(bearingsChanged ? {bearings: JSON.stringify(bearings)} : {}),
                        ...(!sameConfiguration(current.supplements, draft.supplements)
                            ? {supplements: JSON.stringify(draft.supplements)}
                            : {}),
                        ...(defectsChanged ? {possible_defects: JSON.stringify(defects)} : {}),
                        ...(expectedGraphSha256 ? {expectedGraphSha256} : {}),
                        fulcrumPreparationContractVersion: 1,
                    },
                },
                (value) => {
                    if (z.object({id: z.number()}).parse(value).id !== draft.id)
                        throw Error('Неверный ответ сохранения')
                },
                {isCurrent},
            )
        } catch (error) {
            if (error instanceof Error) {
                if (isAggregateSessionError(error) || error.message.startsWith('Доступ запрещён:'))
                    throw error
                if (error.message.startsWith('BLOCK_COPY_SOURCE_CHANGED'))
                    throw new AggregateConflictError(
                        'Исходный агрегат изменился. Повторите вставку блока.',
                    )
                if (error.message.startsWith('BLOCK_PICTURE_CONFLICT'))
                    throw new AggregateConflictError('Рисунок блока изменился на сервере.')
                const refusal = assignmentRefusal(error, draft)
                if (refusal instanceof AggregateConflictError) throw refusal
                if (refusal) throw Error(refusal, {cause: error})
                const code = error.message.split(':', 1)[0] ?? ''
                if (
                    code === 'FRONTRE_TOPOLOGY_RESTORE_CONFLICT' &&
                    error.message.endsWith('incomplete saved shaft transmission pair')
                )
                    throw Error(
                        'Сервер отклонил неполную связь валов. Проверьте, где указан ведущий вал без передачи или передача без ведущего вала. Правки остались в редакторе.',
                        {cause: error},
                    )
                if (code === 'SHAFT_REMOVAL_STALE')
                    throw new AggregateConflictError(
                        'Состав агрегата изменился на сервере. Удаление не записано.',
                    )
                if (code === 'SHAFT_REMOVAL_BLOCKED')
                    throw Error(error.message.slice(code.length + 1).trim(), {cause: error})
                if (Object.hasOwn(topologyRefusals, code))
                    throw Error(topologyRefusals[code], {cause: error})
                if (error instanceof ApiResponseError) {
                    if (
                        /^[А-ЯЁа-яё]/.test(error.message) &&
                        !/[A-Z]{2,}_|[\r\n]/.test(error.message)
                    )
                        throw error
                    throw Error('Сервер отклонил запись агрегата. Правки остались в редакторе.', {
                        cause: error,
                    })
                }
            }
            throw new AggregateReloadRequiredError(
                'Результат записи неизвестен. Обновите данные перед повтором.',
                {cause: error},
            )
        }
        // При повторе после частичной записи сервер уже может вернуть новый состав.
        if (!isCurrent()) throw Error('Сессия завершена.')
        if (!removal)
            await syncMasterShaft(
                draft.id,
                original.shafts,
                draft.shafts,
                current.shafts,
                isCurrent,
            )
        try {
            const rows = await this.read(draft.id)
            const read = this.parse(rows, draft.id)
            if (removal) {
                verifyShaftRemoval(original, draft, read)
                await verifyRemovalMaster(draft.id, removal.target)
            }
            if (edits.length) {
                const actual = new Map(read.blocks.map((row) => [row.id, row]))
                for (const edit of edits) {
                    const saved = actual.get(edit.blockId)?.diesBlockPicturesV1 as
                        | Record<string, unknown>
                        | undefined
                    if (!sameConfiguration(saved?.[edit.kind], edit.value))
                        throw Error('Рисунок блока не сохранён.')
                }
            }
            if (bearingsChanged || defectsChanged)
                verifyCatalogSelection({bearings, defects, expectedGraphSha256}, read)
            return rows
        } catch (error) {
            throw new AggregateReloadRequiredError(
                'Запись отправлена, но не удалось перечитать данные. Обновите данные перед повтором.',
                {cause: error},
            )
        }
    },
}
