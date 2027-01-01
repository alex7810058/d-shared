import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef} from 'react'
import {toast} from 'sonner'

import {queryKeys, RequestContextChangedError} from '@/shared/api'

import {exportFalconRoute} from '../api/falcon-route-export'
import type {FalconTaskItem} from '../api/falcon-task'
import {falconRouteNameSchema} from '../model/falcon-route-name'
import {downloadReceptionFile} from '../utils/download-reception-file'

/** Скачивает пакет выбранного маршрута, пока форма остаётся в том же файловом режиме. */
export function useFalconRouteExport(
    items: FalconTaskItem[],
    routeName: string,
    enabled: boolean,
    hubUid?: string,
) {
    const client = useQueryClient()
    const name = routeName.trim()
    const itemsKey = JSON.stringify(items)
    const scope = useMemo(
        () => ({items: JSON.parse(itemsKey) as FalconTaskItem[], name, enabled, hubUid}),
        [itemsKey, name, enabled, hubUid],
    )
    const current = useRef<typeof scope | null>(null)
    useLayoutEffect(() => {
        current.current = scope
        return () => {
            current.current = null
        }
    }, [scope])
    const command = useMutation({
        mutationKey: queryKeys.dataImport.exchange,
        mutationFn: (operation: () => Promise<void>) => operation(),
        retry: false,
        gcTime: 0,
    })
    const canExport =
        enabled &&
        scope.items.length > 0 &&
        falconRouteNameSchema.safeParse(name).success &&
        !command.isPending

    function exportRoute() {
        if (
            !canExport ||
            current.current !== scope ||
            client.isMutating({mutationKey: queryKeys.dataImport.exchange, exact: true}) ||
            client.isMutating({mutationKey: queryKeys.dataImport.acquire, exact: true})
        )
            return
        command.mutate(async () => {
            const id = toast.loading('Подготовка файла Falcon…')
            const isCurrent = () => current.current === scope
            try {
                const single = scope.items.length === 1 ? scope.items[0] : undefined
                const file = await exportFalconRoute(
                    single?.kind === 'route'
                        ? {measureRouteId: single.measureRouteId, routeName: name, hubUid}
                        : {items: scope.items, routeName: name, hubUid},
                    isCurrent,
                )
                if (!isCurrent()) return void toast.dismiss(id)
                downloadReceptionFile(file)
                toast.success('Файл маршрута Falcon передан на скачивание', {id})
            } catch (error) {
                if (!isCurrent() || error instanceof RequestContextChangedError) toast.dismiss(id)
                else toast.error('Не удалось скачать файл маршрута Falcon', {id})
            }
        })
    }

    return {busy: command.isPending, canExport, exportRoute}
}
