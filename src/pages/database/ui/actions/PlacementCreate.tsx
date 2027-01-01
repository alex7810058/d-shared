import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'
import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'

const placement = z.looseObject({
    id: z.number(),
    parent_id: z.number().nullable(),
    level: z.number(),
    order_index: z.number().nullable(),
    deleted_at: z.string().nullable(),
    name: z.string(),
})
const load = () =>
    diezApi.request({iface: apiIfaces.unitPlacement, method: apiMethods.getList}, (data) =>
        z.array(placement).parse(data),
    )

export function PlacementCreate({
    parent,
    close,
    onCreated,
}: {
    parent: number | null
    close: () => void
    onCreated?: (id: string) => void
}) {
    const form = useForm<{name: string}>({defaultValues: {name: ''}})
    const client = useQueryClient()
    const mutation = useMutation({
        mutationKey: queryKeys.database.createPlacement,
        mutationFn: async ({name}: {name: string}) => {
            const rows = await load()
            const owner =
                parent === null ? null : rows.find((item) => item.id === parent && !item.deleted_at)
            if (parent !== null && !owner) throw Error('Родительская группа не найдена')
            const order =
                Math.max(
                    0,
                    ...rows
                        .filter((item) => item.parent_id === parent && !item.deleted_at)
                        .map((item) => item.order_index ?? 0),
                ) + 1
            const data = {
                name: name.trim(),
                level: owner ? owner.level + 1 : 1,
                ...(parent === null ? {} : {parent_id: parent}),
                order_index: order,
            }
            const created = await diezApi.request(
                {iface: apiIfaces.unitPlacement, method: apiMethods.create, data},
                (value) => z.object({id: z.number()}).parse(value),
            )
            const saved = (await load()).find((item) => item.id === created.id && !item.deleted_at)
            if (
                !saved ||
                saved.name !== data.name ||
                saved.parent_id !== parent ||
                saved.level !== data.level
            )
                throw Error('Создание не подтверждено повторным чтением')
            return created.id
        },
        onSuccess: async (id) => {
            await client.invalidateQueries({queryKey: queryKeys.equipment.placements})
            close()
            onCreated?.('placement:' + id)
            toast.success(parent === null ? 'Группа создана.' : 'Подгруппа создана.')
        },
    })
    return (
        <form
            className="space-y-4"
            onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        >
            <Label htmlFor="placement-name">Название группы</Label>
            <Input
                id="placement-name"
                {...form.register('name', {
                    validate: (value) => !!value.trim() || 'Введите название',
                })}
            />
            {form.formState.errors.name && <p role="alert">{form.formState.errors.name.message}</p>}
            {mutation.isError && (
                <p role="alert">
                    {mutation.error.message}. Обновите дерево перед повторной попыткой.
                </p>
            )}
            <div className="flex justify-end gap-2">
                <Button
                    type="button"
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={close}
                >
                    Отмена
                </Button>
                <Button type="submit" disabled={mutation.isPending || mutation.isError}>
                    Создать
                </Button>
            </div>
        </form>
    )
}
