import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

const id = z.int().positive()
const rule = z.object({
    sourceId: id,
    name: z.string().min(1),
    targetClassId: id,
    targetNumber: z.int().nonnegative(),
    alternative: z.boolean().nullable(),
    disabled: z.boolean(),
    parameterTargets: z.array(z.int().nonnegative()),
    requiredFulcrumCount: z.int().min(0).max(40).nullable(),
    logicalFulcrumsValid: z.boolean(),
})
const graph = z
    .object({
        contractVersion: z.literal(1),
        shaParityVerified: z.literal(true),
        semanticSha256: z.string().regex(/^[a-f0-9]{64}$/i),
        totalCount: z.int().nonnegative(),
        databaseWritePerformed: z.literal(false),
        states: z.array(rule),
        targetCategoryPaths: z.record(z.string(), z.string()),
        cardRules: z.array(z.object({catalogItemId: id, sourceIds: z.array(id)})),
    })
    .refine(({totalCount, states, cardRules}) => {
        const ids = new Set(states.map((row) => row.sourceId))
        return (
            ids.size === states.length &&
            totalCount === states.length &&
            new Set(cardRules.map((item) => item.catalogItemId)).size === cardRules.length &&
            cardRules.every(
                ({sourceIds}) =>
                    new Set(sourceIds).size === sourceIds.length &&
                    sourceIds.every((value) => ids.has(value)),
            )
        )
    })

export type ProcessorGraph = z.infer<typeof graph>

/** Один согласованный ответ содержит все правила, включая не привязанные к карточкам. */
export const processorChoicesQuery = {
    queryKey: queryKeys.catalogs.processorChoices,
    retry: false,
    queryFn: () =>
        diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.getReferenceDefects,
                data: {includeBindings: true, limit: 10000},
            },
            (value) => graph.parse(value),
        ),
}
