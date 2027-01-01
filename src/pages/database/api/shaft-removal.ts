import {z} from 'zod'

import {readBearings} from '@/entities/aggregate'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {masterShaftSelectionSchema} from '../model/aggregate-properties'
import {sameConfiguration} from '../utils/configuration'
import type {AggregateDraft} from './aggregate-draft-api'
import {assignmentCards} from './assignment-cards'
import {AggregateConflictError, isAggregateSessionError} from './save-errors'

const count = z.int().nonnegative().nullable()
const dependencies = z.object({
    measureRouteItems: count,
    diagnosisRouteItems: count,
})
const preview = z.object({
    contractVersion: z.literal(1),
    id: z.int().positive(),
    databaseWritePerformed: z.literal(false),
    masterShaftNo: z.int().positive().nullable(),
    expectedSnapshot: z.string().regex(/^[0-9a-f]{64}$/i),
    blockIds: z.array(z.string()).default([]),
    shaftIds: z.array(z.string()),
    fulcrumIds: z.array(z.string()),
    dependencies: dependencies.extend({
        vectors: count,
        scalars: count,
        savedMeasurements: count,
        assignedMeasurements: count,
        diagnosisHistory: count,
        diagnosisRuns: count,
        diagnosisDParams: count,
        measurementSamples: count,
    }),
})

type Removal = {id: number; blockIds?: string[]; shaftIds: string[]; fulcrumIds: string[]}

function removedIds(before: {id: string}[], after: {id: string}[]) {
    const kept = new Set(after.map((row) => row.id))
    return before.filter((row) => row.id !== '__fp__' && !kept.has(row.id)).map((row) => row.id)
}

/** Сравнивает состав по ID. В запрос попадают только ранее сохранённые элементы. */
export function shaftRemoval(original: AggregateDraft, draft: AggregateDraft): Removal | undefined {
    const shaftIds = removedIds(original.shafts, draft.shafts)
    const fulcrumIds = removedIds(original.fulcrums, draft.fulcrums)
    const blockIds = removedIds(original.blocks, draft.blocks)
    if (!blockIds.length && !shaftIds.length && !fulcrumIds.length) return
    return {id: original.id, ...(blockIds.length && {blockIds}), shaftIds, fulcrumIds}
}

/** Получает зависимости сохранённых опор и версию исходной конфигурации. */
export async function previewShaftRemoval(data: Removal) {
    return diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.previewShaftRemoval, data},
        (value) => {
            const result = preview.parse(value)
            if (result.id !== data.id) throw Error('Получены зависимости другого агрегата.')
            if (
                !sameConfiguration(result.blockIds, data.blockIds ?? []) ||
                !sameConfiguration(result.shaftIds, data.shaftIds) ||
                !sameConfiguration(result.fulcrumIds, data.fulcrumIds)
            )
                throw Error('Получены зависимости другого состава.')
            return result
        },
    )
}

const etalonPreview = preview.pick({contractVersion: true, databaseWritePerformed: true}).extend({
    dependencies,
    etalonId: z.int().positive(),
    revision: z.int().positive(),
    fulcrumIds: z.array(z.string()),
})

/** Проверяет функции из снимка эталона независимо от рабочей базы. */
export async function previewEtalonFulcrumRemoval(
    etalonId: number,
    expectedRevision: number,
    fulcrumIds: string[],
) {
    return diezApi.request(
        {
            iface: apiIfaces.unit,
            method: apiMethods.previewEtalonFulcrumRemoval,
            data: {etalonId, expectedRevision, fulcrumIds},
        },
        (value) => {
            const result = etalonPreview.parse(value)
            if (
                result.etalonId !== etalonId ||
                result.revision !== expectedRevision ||
                !sameConfiguration(result.fulcrumIds, fulcrumIds)
            )
                throw Error('Получены зависимости другой версии эталона.')
            return result
        },
    )
}

/** Проверяет снимок непосредственно перед записью. Предпросмотр диалога мог устареть. */
export async function prepareShaftRemoval(
    original: AggregateDraft,
    draft: AggregateDraft,
    read: () => Promise<AggregateDraft>,
) {
    const request = shaftRemoval(original, draft)
    if (!request) return
    const {id: _id, ...removed} = request
    const result = await previewShaftRemoval(request).catch((cause: unknown) => {
        if (isAggregateSessionError(cause)) throw cause
        throw Error(
            'Не удалось проверить зависимости удаляемых элементов. Правки остались в редакторе.',
            {cause},
        )
    })
    // Читаем после получения версии. Последующее изменение обнаружит сервер под блокировкой.
    const current = await read()
    for (const key of [
        'blocks',
        'shafts',
        'fulcrums',
        'bearings',
        'supplements',
        'transmissions',
        'possible_defects',
        'diagnosticStatesForCheck',
    ] as const) {
        const before =
            key === 'bearings'
                ? readBearings(original[key])
                : key === 'possible_defects'
                  ? assignmentCards(original[key])
                  : original[key]
        if (!sameConfiguration(before, current[key]))
            throw new AggregateConflictError(
                'Состав агрегата изменился на сервере. Удаление не записано.',
            )
    }
    const selected = result.masterShaftNo
    const previous = original.shafts.find(
        (row) => row.id !== '__fp__' && Number(row.number) === selected,
    )
    const next = draft.shafts.filter((row) => row.id !== '__fp__')
    const target =
        selected === null && original.shafts.some((row) => row.id !== '__fp__')
            ? undefined
            : (next.find((row) => row.id === previous?.id) ?? next[0])
    return {request: {...removed, expectedSnapshot: result.expectedSnapshot}, target}
}

/** После единой записи сверяет номер и ID задающего вала без дополнительной мутации. */
export async function verifyRemovalMaster(
    id: number,
    target: AggregateDraft['shafts'][number] | undefined,
) {
    const saved = await diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.getProperties, data: {id}},
        (value) => masterShaftSelectionSchema.parse(value),
    )
    const number = target ? Number(target.number) : null
    const matches = saved.availableMasterShafts.filter((row) => row.number === number)
    if (
        saved.id !== id ||
        saved.properties.masterShaftNo !== number ||
        (target && (matches.length !== 1 || matches[0]?.id !== target.id))
    )
        throw Error('После удаления не удалось подтвердить задающий вал.')
}
