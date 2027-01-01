import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {falconExchange} from '../api/falcon-exchange'
import type {FalconTaskItem} from '../api/falcon-task'
import {falconRouteNameSchema} from '../model/falcon-route-name'
import type {FalconCollectModel} from './useFalconCollect'

/** Записывает выбранный маршрут после подтверждения и перечитывает каталог. */
export function useFalconRouteUpload(
    collect: FalconCollectModel,
    items: FalconTaskItem[],
    routeName: string,
    onWritten: (location: string) => void,
) {
    const client = useQueryClient()
    const target = collect.target
    const name = routeName.trim()
    const itemsKey = JSON.stringify(items)
    const scope = useMemo(
        () => ({target, items: JSON.parse(itemsKey) as FalconTaskItem[], name}),
        [target, itemsKey, name],
    )
    const current = useRef<typeof scope | null>(null)
    useLayoutEffect(() => {
        current.current = scope
        return () => {
            current.current = null
        }
    }, [scope])
    const [confirmedScope, setConfirmedScope] = useState<typeof scope | null>(null)
    const key = queryKeys.dataImport.falconWriteLock(target?.hubUid, target?.collectPath)
    const {data: locked} = useQuery({
        queryKey: key,
        queryFn: () => false,
        enabled: false,
        initialData: false,
        gcTime: Infinity,
    })
    const command = useMutation({
        mutationKey: queryKeys.dataImport.exchange,
        mutationFn: (operation: () => Promise<void>) => operation(),
        retry: false,
        gcTime: 0,
    })
    const canPrepare =
        !!target &&
        scope.items.length > 0 &&
        falconRouteNameSchema.safeParse(name).success &&
        !locked &&
        !collect.busy &&
        !collect.routes.isError &&
        !collect.routes.isFetching
    const prepared = canPrepare && confirmedScope === scope ? {routeName: name} : undefined

    function execute() {
        if (
            !prepared ||
            !target ||
            !collect.idle() ||
            current.current !== scope ||
            client.getQueryData(key)
        )
            return
        setConfirmedScope(null)
        command.mutate(async () => {
            const id = toast.loading('Запись маршрута в Falcon…')
            client.setQueryData(key, true)
            try {
                const single = scope.items.length === 1 ? scope.items[0] : undefined
                const result =
                    single?.kind === 'route'
                        ? await falconExchange.write(
                              target,
                              single.measureRouteId,
                              prepared.routeName,
                              () => current.current === scope,
                          )
                        : await falconExchange.writeTask(
                              target,
                              scope.items,
                              prepared.routeName,
                              () => current.current === scope,
                          )
                onWritten(result.routeLocation)
            } catch {
                toast.warning('Результат записи не подтверждён. Прочитайте каталог Falcon.', {id})
                return
            }
            client.setQueryData(key, false)
            try {
                await collect.refreshRoutes(target)
                toast.success('Маршрут записан в анализатор', {id})
            } catch {
                toast.warning('Маршрут записан, но каталог Falcon не удалось обновить', {id})
            }
        })
    }

    function read() {
        if (!target || !collect.idle() || collect.routes.isFetching) return
        command.mutate(async () => {
            try {
                const result = await collect.refreshRoutes(target)
                client.setQueryData(key, false)
                if (!result.routes.length) toast.warning('В каталоге Falcon нет маршрутов')
            } catch {
                toast.error('Не удалось прочитать каталог Falcon. Проверьте подключение.')
            }
        })
    }

    return {
        canPrepare,
        prepared,
        locked,
        open: () => {
            if (canPrepare) setConfirmedScope(scope)
        },
        cancel: () => setConfirmedScope(null),
        execute,
        read,
    }
}
