import {useMutation, useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'
import {z} from 'zod'

import {useForgetEquipment} from '@/features/equipment-tree'
import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

/** Скрывает одну группу с сохранением всех вложенных записей. */
export function usePlacementDeletion(id: number, close: () => void) {
    const client = useQueryClient()
    const forget = useForgetEquipment()
    return useMutation({
        mutationKey: queryKeys.database.removePlacement,
        mutationFn: () =>
            diezApi.request(
                {
                    iface: apiIfaces.unitPlacement,
                    method: apiMethods.update,
                    data: {id, deleted_at: new Date().toISOString()},
                },
                (value) =>
                    z.object({id: z.literal(id), deleted_at: z.string().min(1)}).parse(value),
            ),
        onSuccess: () => {
            forget('placement:' + id)
            close()
        },
        onError: () => {
            toast.error('Не удалось подтвердить удаление группы. Проверьте дерево.')
        },
        onSettled: async () => {
            await Promise.all([
                client.invalidateQueries({queryKey: queryKeys.equipment.placements}),
                client.invalidateQueries({queryKey: queryKeys.database.etalonGroupPlacements}),
            ])
        },
    })
}
