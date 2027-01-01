import {z} from 'zod'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {sameConfiguration} from '../utils/configuration'
import {prepareDraft} from '../utils/draft-validation'
import {restoreFulcrumNumbers} from '../utils/fulcrum-numbering'
import {syncFulcrumMarkers, type fulcrumRenumber} from '../utils/renumber-fulcrums'
import {itemBlock} from '../utils/utils'
import type {AggregateDraft} from './aggregate-draft-api'
import {
    AggregateConflictError,
    AggregateReloadRequiredError,
    isAggregateSessionError,
} from './save-errors'
import {topology} from './shaft-removal-readback'

const number = z.int().positive()
const digest = z.string().regex(/^[A-F0-9]{64}$/i)
const move = z.object({
    fulcrumId: z.string(),
    oldNumber: number,
    newNumber: number,
    blockId: z.string(),
})
const preview = z.object({
    unitId: number,
    canApply: z.boolean(),
    databaseWritePerformed: z.literal(false),
    deviceWritePerformed: z.literal(false),
    writePreflight: z.object({technicalReady: z.boolean()}),
    moves: z.array(move),
    blockStarts: z.array(z.object({blockId: z.string(), expectedFirst: number, newFirst: number})),
    digestSha256: digest,
    writeSnapshotDigestSha256: digest.nullable(),
})
const result = z.object({
    uid: number,
    committed: z.literal(true),
    databaseWritePerformed: z.literal(true),
    deviceWritePerformed: z.literal(false),
    moves: z.array(move),
    previewDigestSha256: digest,
})

type Operation = NonNullable<ReturnType<typeof fulcrumRenumber>>

// applyFulcrumRenumber принимает только номера. Любую другую правку нужно сохранить целиком.
function onlyNumbers(before: AggregateDraft, draft: AggregateDraft, operation: Operation) {
    const changed = new Set(operation.blockStarts.map((row) => row.blockId))
    const blocks = new Map(draft.blocks.map((row) => [row.id, row]))
    const points = new Map(draft.fulcrums.map((row) => [row.id, row]))
    const expected = syncFulcrumMarkers({
        ...before,
        blocks: before.blocks.map((row) => {
            const next = blocks.get(row.id)
            return next && changed.has(row.id) && Object.hasOwn(next, 'first_fulcrum')
                ? {...row, first_fulcrum: next.first_fulcrum}
                : row
        }),
        fulcrums: before.fulcrums.map((row) => {
            const next = points.get(row.id)
            if (!next) return row
            return {
                ...row,
                number: next.number,
                ...(row.name === 'Опора ' + String(row.number) &&
                next.name === 'Опора ' + String(next.number)
                    ? {name: next.name}
                    : {}),
            }
        }),
    })
    const parts = (unit: AggregateDraft) => [
        unit.name,
        unit.blocks,
        unit.shafts,
        unit.fulcrums,
        unit.transmissions,
        unit.bearings,
        unit.supplements,
        unit.possible_defects,
    ]
    if (
        !sameConfiguration(parts(expected), parts(draft)) &&
        !sameConfiguration(parts(prepareDraft(before, expected)), parts(draft))
    )
        throw Error(
            'Сохраните перенумерацию опор отдельно от других правок. Изменения остались в редакторе.',
        )
}

/** Проверяет фактические номера, связи и разметку по ответу независимого чтения. */
export function verifyFulcrumRenumber(draft: AggregateDraft, saved: AggregateDraft) {
    if (!sameConfiguration(topology(draft), topology(restoreFulcrumNumbers(saved))))
        throw Error('После записи отличаются номера опор, связи или разметка.')
}

function refusal(error: unknown): never {
    if (isAggregateSessionError(error)) throw error
    const code = error instanceof Error ? error.message : ''
    if (code.includes('STALE'))
        throw new AggregateConflictError('За время правки изменились опоры, маршруты или архив.', {
            cause: error,
        })
    if (code.includes('COLLISION'))
        throw Error('Этот номер уже занят другой опорой.', {cause: error})
    if (code.includes('BEFORE_BLOCK'))
        throw Error('Номер опоры меньше первого номера в её блоке.', {cause: error})
    if (code.includes('RESERVED') || code.includes('SERVICE_POINT'))
        throw Error('Сервер не поддерживает перенумерацию служебных точек.', {cause: error})
    throw Error('Сервер не подтвердил перенумерацию опор. Правки остались в редакторе.', {
        cause: error,
    })
}

/** Записывает номера, текущие связи и архив одной операцией без последующего обычного update. */
export async function saveFulcrumRenumber(
    original: AggregateDraft,
    draft: AggregateDraft,
    operation: Operation,
    read: () => Promise<AggregateDraft>,
    isCurrent: () => boolean = () => true,
) {
    const before = restoreFulcrumNumbers(original)
    onlyNumbers(before, draft, operation)
    const data = {id: original.id, ...operation}
    const plan = await diezApi
        .request({iface: apiIfaces.unit, method: apiMethods.previewFulcrumRenumber, data}, (v) =>
            preview.parse(v),
        )
        .catch(refusal)
    const owners = new Map(before.fulcrums.map((row) => [row.id, itemBlock(before, row)]))
    const moves = operation.changes
        .map(({fulcrumId, expectedOldNumber, newNumber}) => ({
            fulcrumId,
            oldNumber: expectedOldNumber,
            newNumber,
            blockId: owners.get(fulcrumId),
        }))
        .sort((a, b) => a.oldNumber - b.oldNumber)
    if (
        plan.unitId !== original.id ||
        !sameConfiguration(moves, plan.moves) ||
        !sameConfiguration(plan.blockStarts, operation.blockStarts)
    )
        throw new AggregateConflictError('Сервер вернул план для другого состава опор.')
    if (!plan.writePreflight.technicalReady || !plan.writeSnapshotDigestSha256)
        throw Error(
            'Не удалось проверить маршруты и архив для перенумерации. Правки остались в редакторе.',
        )
    if (!plan.canApply)
        throw Error(
            'Для этой машины сервер не разрешает перенумерацию. Правки остались в редакторе.',
        )
    // Версия из плана защищает от изменений между этим чтением и записью под блокировкой.
    if (!isCurrent()) throw Error('Сессия завершена.')
    const current = await read()
    if (!isCurrent()) throw Error('Сессия завершена.')
    if (!sameConfiguration(topology(before), topology(restoreFulcrumNumbers(current))))
        throw new AggregateConflictError('Состав агрегата изменился на сервере.')
    try {
        const saved = await diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.applyFulcrumRenumber,
                data: {
                    ...data,
                    confirmAction: 'apply',
                    expectedPreviewDigest: plan.digestSha256,
                    expectedWriteSnapshotDigestSha256: plan.writeSnapshotDigestSha256,
                },
            },
            (v) => result.parse(v),
            {isCurrent},
        )
        if (
            saved.uid !== data.id ||
            saved.previewDigestSha256 !== plan.digestSha256 ||
            !sameConfiguration(saved.moves, moves)
        )
            throw Error('Ответ относится к другой перенумерации.')
    } catch (error) {
        if (error instanceof ApiResponseError || isAggregateSessionError(error)) refusal(error)
        throw new AggregateReloadRequiredError(
            'Результат перенумерации неизвестен. Обновите данные перед повтором.',
            {cause: error},
        )
    }
    try {
        const saved = await read()
        verifyFulcrumRenumber(draft, saved)
        return [saved]
    } catch (error) {
        throw new AggregateReloadRequiredError(
            'Запись отправлена, но повторное чтение опор не подтверждено. Обновите данные.',
            {cause: error},
        )
    }
}
