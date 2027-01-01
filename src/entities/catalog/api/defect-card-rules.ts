import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const sourceIdSchema = z.number().int().positive()
const snapshotSchema = z
    .object({
        contractVersion: z.literal(1),
        catalogItemId: z.number(),
        catalogCard: z.object({
            categoryPath: z.string().optional(),
            details: z.unknown().optional(),
        }),
        linkOrigin: z.enum(['none', 'legacy-single', 'explicit']),
        graphSemanticSha256: z.string().optional(),
        shaParityVerified: z.boolean().optional(),
        sourceIds: z.array(sourceIdSchema),
        rules: z.array(z.looseObject({sourceId: sourceIdSchema, name: z.string()})),
    })
    .refine(
        ({sourceIds, rules, linkOrigin}) =>
            sourceIds.length === rules.length &&
            new Set(sourceIds).size === sourceIds.length &&
            sourceIds.every((id, index) => id === rules[index]?.sourceId) &&
            (linkOrigin !== 'none' || rules.length === 0) &&
            (linkOrigin !== 'legacy-single' || rules.length === 1),
    )

/** Получает сохранённые связи карточки, включая явный пустой набор и несколько правил. */
export function readDefectCardRules(itemId: number) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getReferenceDefectCardRules,
            data: {catalogItemId: itemId},
        },
        (value) => {
            const result = snapshotSchema.parse(value)
            if (result.catalogItemId !== itemId) throw new Error('Получены правила другого дефекта')
            return result
        },
    )
}
