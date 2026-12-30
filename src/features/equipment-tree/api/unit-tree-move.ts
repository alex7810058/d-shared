import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {buildUnitTreeMove, UnitTreeMoveRequest} from '../utils/unit-tree-move'

const idSchema = z.number().int().positive()
const orderSchema = z.array(idSchema)
const previewSchema = z.object({
    canBuildModernOrderPlan: z.boolean(),
    blockers: z.array(z.string()),
    sourceSnapshotSha256: z.string().min(1),
    currentSourcePlacementId: idSchema.nullable(),
    destinationPlacementId: idSchema,
    sourceOrderBefore: orderSchema.nullable(),
    destinationOrderBefore: orderSchema.nullable(),
    sourceOrderAfter: orderSchema.nullable(),
    destinationOrderAfter: orderSchema.nullable(),
})

const storedUnitSchema = z
    .object({
        id: idSchema,
        placement_id: idSchema.nullable(),
        order_index: z.number().int().nullable(),
        lifecycleState: z.enum(['active', 'archived']),
    })
    .nullable()

export type UnitTreeMovePlan = {
    request: UnitTreeMoveRequest
    sha: string
    sourcePlacementId: number
    sourceOrder: number[]
    destinationOrder: number[]
}

/** Запрашивает план перемещения без записи и проверяет его по отправленному порядку. */
export async function previewUnitTreeMove(move: NonNullable<ReturnType<typeof buildUnitTreeMove>>) {
    const {request, sourcePlacementId, sourceBefore, destinationBefore} = move
    const preview = await diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.previewTreeMove, data: request},
        (data) => previewSchema.parse(data),
    )
    if (!preview.canBuildModernOrderPlan || preview.blockers.length) {
        throw new Error(preview.blockers.join(', ') || 'Не удалось подготовить порядок агрегатов')
    }
    if (
        preview.currentSourcePlacementId !== sourcePlacementId ||
        preview.destinationPlacementId !== request.targetPlacementId ||
        !preview.sourceOrderAfter ||
        !preview.destinationOrderAfter ||
        preview.sourceOrderAfter.join() !==
            (request.explicitSourceOrderAfter ?? request.explicitDestinationOrderAfter).join() ||
        preview.destinationOrderAfter.join() !== request.explicitDestinationOrderAfter.join()
    ) {
        throw new Error('Полученный порядок агрегатов отличается от запрошенного')
    }
    if (
        (preview.sourceOrderBefore && preview.sourceOrderBefore.join() !== sourceBefore.join()) ||
        (preview.destinationOrderBefore &&
            preview.destinationOrderBefore.join() !== destinationBefore.join())
    )
        throw new Error('TREE_MOVE_08C_STALE_SNAPSHOT')
    return {
        request,
        sha: preview.sourceSnapshotSha256,
        sourcePlacementId,
        sourceOrder: preview.sourceOrderAfter,
        destinationOrder: preview.destinationOrderAfter,
    } satisfies UnitTreeMovePlan
}

/** Отправляет одну команду записи со снимком из предпросмотра. */
export function applyUnitTreeMove(plan: UnitTreeMovePlan) {
    return diezApi.request(
        {
            iface: apiIfaces.unit,
            method: apiMethods.applyTreeMove,
            data: {...plan.request, expectedSourceSnapshotSha256: plan.sha, confirmAction: 'apply'},
        },
        (data) => z.object({databaseWritePerformed: z.literal(true)}).parse(data),
    )
}

/** Сверяет место и индекс каждого затронутого агрегата по независимому чтению. */
export async function verifyUnitTreeMove(plan: UnitTreeMovePlan) {
    const expected = new Map<number, {placementId: number; index: number}>()
    plan.sourceOrder.forEach((id, index) =>
        expected.set(id, {placementId: plan.sourcePlacementId, index}),
    )
    plan.destinationOrder.forEach((id, index) =>
        expected.set(id, {placementId: plan.request.targetPlacementId, index}),
    )
    const entries = [...expected]
    const batchSize = 8
    let matches = true
    for (let start = 0; start < entries.length; start += batchSize) {
        const results = await Promise.allSettled(
            entries.slice(start, start + batchSize).map(async ([id, {placementId, index}]) => {
                const row = await diezApi.request(
                    {iface: apiIfaces.unit, method: apiMethods.getOne, data: {id}},
                    (data) => storedUnitSchema.parse(data),
                )
                return (
                    row?.id === id &&
                    row.lifecycleState === 'active' &&
                    row.placement_id === placementId &&
                    row.order_index === index
                )
            }),
        )
        if (results.some((result) => result.status === 'rejected'))
            throw new Error('Чтение агрегатов не завершено')
        matches =
            results.every((result) => result.status === 'fulfilled' && result.value) && matches
    }
    return matches
}
