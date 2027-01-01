import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

export type ReferenceDefectCreate = {
    name: string
    categoryId: number
    targetClassId: number
    /** Индекс цели в API, начиная с нуля. */
    targetNumber: number
    alternative: boolean
    expectedSemanticSha256: string
}

export type ReferenceDefectEdit = Omit<ReferenceDefectCreate, 'alternative'> & ReferenceDefectDelete

type ReferenceDefectDelete = {
    catalogItemId: number
    sourceId: number
    expectedSemanticSha256: string
}

const iface = apiIfaces.diaes
const sha = z.string().regex(/^[a-f0-9]{64}$/i)
const graph = z.object({
    contractVersion: z.literal(1),
    shaParityVerified: z.literal(true),
    semanticSha256: sha,
})
const write = z.object({
    contractVersion: z.literal(1),
    catalogItemId: z.int().positive(),
    sourceId: z.int().positive(),
    changed: z.literal(true),
    previousSemanticSha256: sha,
    semanticSha256: sha,
    databaseWritePerformed: z.literal(true),
    deviceWritePerformed: z.literal(false),
    refreshPublished: z.boolean(),
})
const capabilities = z.object({
    methods: z.record(z.string(), z.unknown()),
    referenceDefects: z.record(z.string(), z.unknown()).optional(),
})
const paths = z.record(z.string().regex(/^[1-9]\d*$/), z.string().trim().min(1))

function parseCapabilities(value: unknown) {
    const data = capabilities.safeParse(value).data
    const flags = data?.referenceDefects
    const writable = flags?.serverWriteEnabled === true
    const createTargetCategoryPaths = paths.safeParse(flags?.createTargetCategoryPaths).data ?? {}
    return {
        editMethod:
            writable &&
            flags.targetNumberBase === 0 &&
            data?.methods[apiMethods.editReferenceDefect] === true,
        updateMethod: data?.methods[apiMethods.updateReferenceDefect] === true,
        canCreate:
            writable &&
            data?.methods[apiMethods.createReferenceDefect] === true &&
            flags.createSupported === true &&
            flags.ruleCreateSupported === true &&
            flags.targetNumberBase === 0 &&
            Object.keys(createTargetCategoryPaths).length > 0,
        canDelete:
            writable &&
            data?.methods[apiMethods.deleteReferenceDefect] === true &&
            flags.deleteSupported === true &&
            flags.ruleDeleteSupported === true,
        createTargetCategoryPaths,
    }
}

function confirmedWrite(result: z.infer<typeof write> | undefined, expected: string) {
    if (
        !result ||
        result.previousSemanticSha256.toUpperCase() !== expected.toUpperCase() ||
        result.semanticSha256.toUpperCase() === expected.toUpperCase()
    )
        throw new Error(
            'Сервер не подтвердил изменение. Проверьте справочник перед повторной попыткой.',
        )
    return {
        catalogItemId: result.catalogItemId,
        sourceId: result.sourceId,
        semanticSha256: result.semanticSha256,
        refreshFailed: !result.refreshPublished,
    }
}

export const referenceDefectRepository = {
    capabilities: () =>
        diezApi.request({iface, method: apiMethods.getCapabilities}, parseCapabilities),
    graphSha: () =>
        diezApi.request({iface, method: apiMethods.getReferenceDefects}, (value) => {
            const result = graph.safeParse(value)
            if (!result.success)
                throw new Error('Не удалось проверить версию справочника дефектов.')
            return result.data.semanticSha256
        }),
    create: (data: ReferenceDefectCreate) =>
        diezApi.request({iface, method: apiMethods.createReferenceDefect, data}, (value) => {
            const created = write
                .extend({
                    created: z.literal(true),
                    updatedState: z.object({
                        sourceId: z.int().positive(),
                        name: z.literal(data.name.trim()),
                        targetClassId: z.literal(data.targetClassId),
                        targetNumber: z.literal(data.targetNumber),
                        alternative: z.literal(data.alternative),
                    }),
                })
                .refine((result) => result.sourceId === result.updatedState.sourceId)
            return confirmedWrite(created.safeParse(value).data, data.expectedSemanticSha256)
        }),
    edit: (data: ReferenceDefectEdit) =>
        diezApi.request({iface, method: apiMethods.editReferenceDefect, data}, (value) => {
            const edit = write.extend({
                catalogItemId: z.literal(data.catalogItemId),
                sourceId: z.literal(data.sourceId),
                updatedState: z.object({
                    sourceId: z.literal(data.sourceId),
                    name: z.literal(data.name),
                    targetNumber: z.literal(data.targetNumber),
                    targetClassId: z.literal(data.targetClassId),
                }),
            })
            const unchanged = edit.extend({
                changed: z.literal(false),
                databaseWritePerformed: z.literal(false),
                refreshPublished: z.undefined().optional(),
                previousSemanticSha256: z.literal(data.expectedSemanticSha256),
                semanticSha256: z.literal(data.expectedSemanticSha256),
            })
            if (unchanged.safeParse(value).success)
                return {
                    changed: false,
                    refreshFailed: false,
                    semanticSha256: data.expectedSemanticSha256,
                }
            return {
                ...confirmedWrite(edit.safeParse(value).data, data.expectedSemanticSha256),
                changed: true,
            }
        }),
    remove: (data: ReferenceDefectDelete) =>
        diezApi.request({iface, method: apiMethods.deleteReferenceDefect, data}, (value) => {
            const deleted = write.extend({
                deleted: z.literal(true),
                catalogItemId: z.literal(data.catalogItemId),
                sourceId: z.literal(data.sourceId),
            })
            return confirmedWrite(deleted.safeParse(value).data, data.expectedSemanticSha256)
        }),
}
