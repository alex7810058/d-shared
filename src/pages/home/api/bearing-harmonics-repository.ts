import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const object = z.record(z.string(), z.unknown())
const catalogItemIdSchema = z
    .union([z.number(), z.string().regex(/^\d+$/).transform(Number)])
    .pipe(z.int32().positive())
const rows = z.union([
    z.array(object),
    z.object({rows: z.array(object)}),
    z.object({data: z.array(object)}),
])
const fulcrumsSchema = z.object({
    contractVersion: z.literal(1),
    uid: z.number().int().positive(),
    fulcrums: z.array(
        z.object({fulcrumId: z.string().min(1), number: z.number().int().positive()}),
    ),
})

export type BearingHarmonicsConfiguration = {
    fulcrums: z.infer<typeof fulcrumsSchema>['fulcrums']
    bearings: Record<string, unknown>[]
    catalog: Record<string, unknown>[]
    catalogUnavailable?: true
    topologyUnavailable?: true
    topology?: {
        fulcrums: Record<string, unknown>[]
        shafts: Record<string, unknown>[]
        transmissions: Record<string, unknown>[]
        supplements?: Record<string, unknown>[]
    }
}

function parseRows(value: unknown) {
    const result = rows.parse(value)
    return Array.isArray(result) ? result : 'rows' in result ? result.rows : result.data
}

function parseTopologyRows(value: unknown) {
    if (value == null) return []
    try {
        const result = z
            .array(object)
            .safeParse(typeof value === 'string' ? JSON.parse(value) : value)
        return result.success ? result.data : undefined
    } catch {
        return undefined
    }
}

function readTopology(
    unit: Record<string, unknown>,
): Pick<BearingHarmonicsConfiguration, 'topology' | 'topologyUnavailable'> {
    if (
        unit.fulcrums === undefined &&
        unit.shafts === undefined &&
        unit.transmissions === undefined
    )
        return {}
    const fulcrums = parseTopologyRows(unit.fulcrums)
    const shafts = parseTopologyRows(unit.shafts)
    const transmissions = parseTopologyRows(unit.transmissions)
    if (!fulcrums || !shafts || !transmissions) return {topologyUnavailable: true}
    const supplements = parseTopologyRows(unit.supplements)
    return {topology: {fulcrums, shafts, transmissions, supplements}}
}

/** Загружает текущие опоры, подшипники и механические связи агрегата. */
export async function getBearingHarmonicsConfiguration(
    uid: number,
): Promise<BearingHarmonicsConfiguration> {
    if (!Number.isSafeInteger(uid) || uid <= 0) throw Error('Некорректный ID агрегата')
    const [fulcrums, units] = await Promise.all([
        diezApi.request(
            {iface: apiIfaces.hub, method: apiMethods.getAggregateFulcrums, data: {uid}},
            (value) => fulcrumsSchema.parse(value),
        ),
        diezApi.request(
            {iface: apiIfaces.unit, method: apiMethods.getList, where: `id = ${uid}`},
            parseRows,
        ),
    ])
    if (fulcrums.uid !== uid) throw Error('Некорректный ответ по опорам агрегата')
    const [unit, duplicate] = units.filter((item) => item.id === uid && !item.deleted_at)
    if (!unit || duplicate) throw Error('Не удалось однозначно определить агрегат')
    const topology = readTopology(unit)
    const raw = unit.bearings ?? []
    const ids = new Set<number>()
    const bearings = z
        .array(object)
        .parse(typeof raw === 'string' ? JSON.parse(raw) : raw)
        .map((item) => {
            const id = catalogItemIdSchema.safeParse(item.catalogItemId)
            if (!id.success) return item
            ids.add(id.data)
            return {...item, catalogItemId: id.data}
        })
    const catalog = ids.size
        ? await diezApi
              .request(
                  {
                      iface: apiIfaces.catalogItemBase,
                      method: apiMethods.getList,
                      where: `id IN (${[...ids].join(',')})`,
                  },
                  parseRows,
              )
              .catch(() => undefined)
        : []
    return catalog
        ? {fulcrums: fulcrums.fulcrums, bearings, catalog, ...topology}
        : {
              fulcrums: fulcrums.fulcrums,
              bearings,
              catalog: [],
              catalogUnavailable: true,
              ...topology,
          }
}
