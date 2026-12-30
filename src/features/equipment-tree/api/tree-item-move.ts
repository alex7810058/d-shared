import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {TreeItemMovePlan} from '../utils/tree-item-move'

const id = z.int().positive()
const reply = z.object({
    databaseWritePerformed: z.literal(true),
    kind: z.enum(['category', 'placement', 'etalon']),
    id,
    sourceParentId: id.nullable(),
    targetParentId: id.nullable(),
    sourceOrder: z.array(id),
    destinationOrder: z.array(id),
})

/** Отправляет единственную запись порядка и сверяет подтверждение с запрошенными списками. */
export function moveTreeItem(plan: TreeItemMovePlan) {
    const {request} = plan
    return diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.moveTreeItem, data: request},
        (raw) => {
            const result = reply.safeParse(raw)
            const data = result.data
            if (
                !data ||
                data.kind !== request.kind ||
                data.id !== request.id ||
                data.sourceParentId !== request.sourceParentId ||
                data.targetParentId !== request.targetParentId ||
                data.sourceOrder.join() !== plan.sourceOrder.join() ||
                data.destinationOrder.join() !== plan.destinationOrder.join()
            )
                throw Error('TREE_ITEM_REPLY_MISMATCH')
            return data
        },
    )
}
