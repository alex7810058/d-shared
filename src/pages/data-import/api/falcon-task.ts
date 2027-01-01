import {z} from 'zod'

import {positiveIdSchema} from '@/shared/lib/validation'

const contourPoint = z.int().min(1).max(99)
const route = z.object({
    kind: z.literal('route'),
    unitUid: positiveIdSchema,
    measureRouteId: positiveIdSchema,
})
const contour = z
    .object({
        kind: z.literal('contour'),
        unitUid: positiveIdSchema,
        mode: z.literal([31, 32]),
        pointNo: contourPoint,
    })
    .refine(({mode, pointNo}) => mode !== 32 || pointNo === 1)

/** Упорядоченный состав задания Falcon с реальными ID агрегатов и маршрутов. */
export const falconTaskItemsSchema = z.array(z.union([route, contour])).min(1)

export type FalconTaskItem = z.infer<typeof falconTaskItemsSchema>[number]
