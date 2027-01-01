import {z} from 'zod'

import {canonicalBearings, readBearings, schemeImagesApi} from '@/entities/aggregate'
import {apiIfaces, apiMethods, ApiResponseError, diezApi, getUnitList} from '@/shared/api'

import {sameConfiguration, transferredBlocks} from '../utils/configuration'
import {aggregateCopyRefusal, unconfirmedCreationMessage} from './aggregate-copy-errors'
import {assignmentCards} from './assignment-cards'

const inputSchema = z.object({
    name: z.string().trim().min(1),
    unitid: z.string().trim().min(1),
    placement_id: z.number().int().positive(),
})
const rowSchema = z.looseObject({
    id: z.number().int().positive(),
    name: z.string(),
    unitid: z.string(),
    placement_id: z.number().nullable(),
    deleted_at: z.string().nullable(),
})
/** Позиции маршрутов проверяет сервер до фиксации. У копии собственные ID. */
function copiedShafts(value: unknown): unknown {
    const shafts: unknown = typeof value === 'string' ? JSON.parse(value) : value
    if (!Array.isArray(shafts)) return shafts
    return shafts.flatMap((shaft: unknown) => {
        if (!shaft || typeof shaft !== 'object' || !('id' in shaft) || shaft.id !== '__fp__')
            return [shaft]
        const {_dies_copy_route_slots_v1: _slots, ...marker} = shaft as Record<string, unknown>
        return Object.keys(marker).length === 1 ? [] : [marker]
    })
}

const collection = z.array(z.unknown())
const digest = z.string().regex(/^[a-f0-9]{64}$/i)
const sourceSchema = z.object({
    sourceId: z.number().int().positive(),
    name: z.string(),
    snapshotSha256: digest,
    graphSha256: digest.nullable(),
    pictures: z.object({functional: z.string(), cinematic: z.string()}).optional(),
    configuration: z.object({
        blocks: collection,
        shafts: collection,
        fulcrums: collection,
        bearings: collection,
        transmissions: collection,
        supplements: collection,
        possible_defects: collection,
        description: z.string().nullish(),
        template: z.string().nullish(),
        tcatalog: z.string().nullish(),
        allow_multiple_input_shafts: z.boolean().nullish(),
    }),
})

export class AggregateCopyUnconfirmedError extends Error {
    readonly aggregateId?: number
    constructor(aggregateId?: number, identifier?: string) {
        super(
            aggregateId
                ? `Агрегат ${aggregateId} создан, но перенос не подтверждён. Проверьте его в рабочей базе перед повтором.`
                : unconfirmedCreationMessage(identifier),
        )
        this.aggregateId = aggregateId
    }
}

export type AggregateCopySource = z.infer<typeof sourceSchema> & {
    pictures: {functional: string; cinematic: string}
    picturesInTransaction?: boolean
}

/** Использует схемы из снимка API. На прежнем сервере читает их отдельно. */
export async function loadAggregateCopySource(sourceId: number): Promise<AggregateCopySource> {
    const source = await diezApi
        .request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.getAggregateCopySource,
                data: {id: sourceId},
            },
            (value) => {
                const result = sourceSchema.safeParse(value)
                if (!result.success || result.data.sourceId !== sourceId)
                    throw Error('Сервер вернул неполный или неверный снимок агрегата.')
                return result.data
            },
        )
        .catch((error: unknown) => {
            throw error instanceof ApiResponseError ? (aggregateCopyRefusal(error) ?? error) : error
        })
    return structuredClone({
        ...source,
        picturesInTransaction: source.pictures !== undefined,
        pictures: source.pictures ?? (await schemeImagesApi.load(sourceId)),
    })
}

type AutomaticTarget = {placement_id: number; afterUnitId: number | null; autoIdentity: true}

/** Передаёт выбор позиции и свободного идентификатора в транзакцию копирования. */
export async function pasteAggregate(
    source: AggregateCopySource,
    placementId: number,
    afterUnitId: number | null,
    isCurrent = () => true,
) {
    const rows = z.array(rowSchema).parse(await getUnitList())
    return copySnapshot(
        source,
        {placement_id: placementId, afterUnitId, autoIdentity: true},
        rows,
        isCurrent,
    )
}

/** Создаёт независимую копию сохранённой конфигурации и изображений, подтверждая результат чтением. */
export async function copyAggregate(
    sourceId: number | AggregateCopySource,
    input: z.infer<typeof inputSchema>,
): Promise<{id: number}> {
    const target = inputSchema.parse(input)
    const snapshot =
        typeof sourceId === 'number' ? await loadAggregateCopySource(sourceId) : sourceId
    const rows = z.array(rowSchema).parse(await getUnitList())
    return copySnapshot(snapshot, target, rows)
}

async function copySnapshot(
    snapshot: AggregateCopySource,
    target: z.infer<typeof inputSchema> | AutomaticTarget,
    rows: z.infer<typeof rowSchema>[],
    isCurrent = () => true,
) {
    if (!isCurrent()) throw Error('Сессия завершена.')
    const automatic = 'autoIdentity' in target
    if (
        !automatic &&
        rows.some((row) => row.unitid.toLocaleLowerCase() === target.unitid.toLocaleLowerCase())
    )
        throw Error('Этот идентификатор агрегата уже используется')
    if (
        !automatic &&
        rows.some(
            (row) =>
                !row.deleted_at &&
                row.placement_id === target.placement_id &&
                row.name === target.name,
        )
    )
        throw Error('Такое название уже используется в выбранном размещении')
    const {pictures} = snapshot
    const configuration = {
        ...snapshot.configuration,
        blocks: transferredBlocks(snapshot.configuration.blocks),
        bearings: canonicalBearings(snapshot.configuration.bearings),
        possible_defects: assignmentCards(snapshot.configuration.possible_defects),
    }
    let created: {id: number}
    let identity: z.infer<typeof inputSchema>
    try {
        const response = await diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.copyAggregate,
                data: {
                    ...target,
                    sourceId: snapshot.sourceId,
                    snapshotSha256: snapshot.snapshotSha256,
                    graphSha256: snapshot.graphSha256,
                },
            },
            (value) => ({
                id: z.object({id: z.int().positive()}).parse(value).id,
                identity: automatic ? inputSchema.parse(value) : target,
            }),
            {isCurrent},
        )
        created = {id: response.id}
        identity = response.identity
        if (identity.placement_id !== target.placement_id) throw Error('Другое размещение')
        if (created.id === snapshot.sourceId || rows.some((row) => row.id === created.id))
            throw Error('Неверный ID копии')
    } catch (error) {
        if (error instanceof ApiResponseError) {
            const refusal = aggregateCopyRefusal(error, configuration)
            if (refusal) throw refusal
        }
        throw new AggregateCopyUnconfirmedError(undefined, automatic ? undefined : target.unitid)
    }
    try {
        if (!isCurrent()) throw Error('Сессия завершена.')
        if (!snapshot.picturesInTransaction) {
            for (const kind of ['functional', 'cinematic'] as const)
                if (pictures[kind] && isCurrent())
                    await schemeImagesApi.save(created.id, kind, pictures[kind])
        }
        const saved = z
            .array(rowSchema)
            .parse(await getUnitList())
            .find((row) => row.id === created.id && !row.deleted_at)
        if (
            !saved ||
            !Object.entries({...identity, ...configuration}).every(([key, expected]) => {
                if (key === 'shafts')
                    return sameConfiguration(copiedShafts(saved[key]), copiedShafts(expected))
                if (key === 'blocks')
                    return sameConfiguration(transferredBlocks(saved[key]), expected)
                if (key === 'bearings') return sameConfiguration(readBearings(saved[key]), expected)
                if (key === 'possible_defects')
                    return sameConfiguration(assignmentCards(saved[key]), expected)
                const actual = saved[key]
                return sameConfiguration(
                    typeof actual === 'string' && Array.isArray(expected)
                        ? JSON.parse(actual)
                        : actual,
                    expected,
                )
            })
        )
            throw Error('Состав копии отличается')
        if (!sameConfiguration(await schemeImagesApi.load(created.id), pictures))
            throw Error('Изображения копии отличаются')
    } catch {
        throw new AggregateCopyUnconfirmedError(created.id)
    }
    return created
}
