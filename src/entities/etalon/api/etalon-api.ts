import {z} from 'zod'

import {resources} from '@/entities/machine-properties'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const id = z.int().positive()
const summary = z.object({
    etalonId: id,
    revision: id,
    name: z.string().trim().min(1),
    parentCategoryId: id.nullable().default(null),
    templateName: z.string().nullish(),
    machineName: z.string().nullish(),
    machineUnitId: z.string().nullish(),
    orderIndex: z.int().nullish(),
    archived: z.boolean(),
})
const active = summary.extend({archived: z.literal(false)})
const list = z.object({
    reportOptions: resources.reportOptions,
    contractVersion: z.literal(1),
    databaseWritePerformed: z.literal(false),
    items: z.array(active),
})
const rows = z.array(z.unknown())
const configuration = z.object({
    blocks: rows,
    shafts: rows,
    fulcrums: rows,
    bearings: rows,
    transmissions: rows,
    supplements: rows,
})
const card = active.extend({
    assignmentVersionChanges: z.unknown().optional(),
    independentVersionChanges: z.unknown().optional(),
    sourceUnitId: id.nullable().default(null),
    contractVersion: z.literal(1),
    databaseWritePerformed: z.boolean(),
    snapshot: z.object({
        ...resources,
        availableMasterShafts: z
            .array(z.object({id: z.string(), blockId: z.string(), number: z.int().nullable()}))
            .optional(),
        version: z.literal(1),
        properties: z.record(z.string(), z.unknown()),
        configuration,
        defects: rows,
        diesEditableDiagnosticStatesV1: z.unknown().optional(),
        images: z.object({functional: z.string(), cinematic: z.string()}),
        markup: z.record(z.string(), z.unknown()).nullable(),
    }),
})
const result = card.extend({changed: z.boolean()})
const archive = summary.extend({
    archived: z.literal(true),
    contractVersion: z.literal(1),
    databaseWritePerformed: z.literal(true),
})

export {summary as etalonSummarySchema}
export type EtalonSummary = z.infer<typeof summary>
export type EtalonCard = z.infer<typeof card>
type Version = {etalonId: number; expectedRevision: number}
type Create = {
    templateName: string
    parentCategoryId?: number | null
    properties?: Record<string, unknown>
}
type Patch = Version & {
    properties?: Record<string, unknown>
    configuration?: Partial<EtalonCard['snapshot']['configuration']>
    fulcrumRenumber?: {
        changes: {fulcrumId: string; expectedOldNumber: number; newNumber: number}[]
        blockStarts: {blockId: string; expectedFirst: number; newFirst: number}[]
    }
    shaftRemoval?: {blockIds: string[]; shaftIds: string[]; fulcrumIds: string[]}
    defects?: unknown[]
    expectedGraphSha256?: string
    images?: Partial<EtalonCard['snapshot']['images']>
}

function verifyId(row: EtalonSummary, etalonId: number, revision: number) {
    if (row.etalonId !== etalonId || row.revision !== revision)
        throw Error('Ключ или ревизия эталона не совпали с ожидаемыми.')
}

const iface = apiIfaces.unit

/** Читает и изменяет записи R13 по их собственным ключам и ревизиям. */
export const etalonApi = {
    list: async (): Promise<EtalonSummary[]> => (await etalonApi.catalog()).items,
    catalog: () => {
        return diezApi.request(
            {iface, method: apiMethods.listEtalons, data: {includeArchived: false}},
            (payload) => {
                const {items, reportOptions} = list.parse(payload)
                if (new Set(items.map((item) => item.etalonId)).size !== items.length)
                    throw Error('В списке повторяется ключ эталона.')
                return {items, reportOptions}
            },
        )
    },
    get(etalonId: number): Promise<EtalonCard> {
        return diezApi.request(
            {iface, method: apiMethods.getEtalon, data: {etalonId}},
            (payload) => {
                const row = card.parse(payload)
                if (row.etalonId !== etalonId || row.databaseWritePerformed)
                    throw Error('Не удалось подтвердить чтение эталона.')
                return row
            },
        )
    },
    copy(
        data: (
            | Version
            | {
                  sourceUnitId: number
                  snapshotSha256: string
                  graphSha256: string | null
                  missingTemplateName?: string
              }
        ) & {
            parentCategoryId: number | null
            afterEtalonId: number | null
            autoIdentity: true
        },
        isCurrent: () => boolean,
    ): Promise<EtalonCard> {
        const method =
            'sourceUnitId' in data ? apiMethods.createEtalonFromUnit : apiMethods.copyEtalon
        return diezApi.request(
            {iface, method, data},
            (value) => {
                const row = card.parse(value)
                if (
                    !row.databaseWritePerformed ||
                    row.revision !== 1 ||
                    row.parentCategoryId !== data.parentCategoryId ||
                    ('sourceUnitId' in data
                        ? row.sourceUnitId !== data.sourceUnitId
                        : row.etalonId === data.etalonId)
                )
                    throw Error('Не удалось подтвердить создание копии эталона.')
                return row
            },
            {isCurrent},
        )
    },
    create(data: Create): Promise<EtalonCard> {
        return diezApi.request({iface, method: apiMethods.createEmptyEtalon, data}, (payload) => {
            const row = card.parse(payload)
            if (
                !row.databaseWritePerformed ||
                row.revision !== 1 ||
                row.parentCategoryId !== (data.parentCategoryId ?? null) ||
                row.name !== data.templateName.trim()
            )
                throw Error('Не удалось подтвердить создание эталона.')
            return row
        })
    },
    save(data: Patch): Promise<EtalonCard> {
        return diezApi.request({iface, method: apiMethods.saveEtalon, data}, (payload) => {
            const row = result.parse(payload)
            verifyId(row, data.etalonId, data.expectedRevision + Number(row.changed))
            if (row.changed !== row.databaseWritePerformed)
                throw Error('Не удалось подтвердить запись эталона.')
            return row
        })
    },
    archive(data: Version): Promise<EtalonSummary> {
        return diezApi.request({iface, method: apiMethods.archiveEtalon, data}, (payload) => {
            const row = archive.parse(payload)
            verifyId(row, data.etalonId, data.expectedRevision + 1)
            return row
        })
    },
}
