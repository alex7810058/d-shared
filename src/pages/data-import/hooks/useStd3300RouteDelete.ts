import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys, RequestContextChangedError} from '@/shared/api'

import {std3300RouteDelete} from '../api/std3300-route-delete'
import type {DeviceInventoryRoute} from '../model/route-exchange'

type DeleteRequest = {
    deviceKey: string
    routes: readonly DeviceInventoryRoute[]
    isCurrent: () => boolean
}

/** Удаляет выбранные задания по одному и прекращает обмен при неопределённом результате. */
export function useStd3300RouteDelete(deviceKey: string | null) {
    const client = useQueryClient()
    const sessionId = useSessionStore((state) => state.sessionId)
    const active = useRef<object | null>(null)
    useLayoutEffect(() => {
        active.current = {}
        return () => {
            active.current = null
        }
    }, [deviceKey, sessionId])

    const {mutate} = useMutation({
        mutationKey: queryKeys.dataImport.exchange,
        retry: false,
        gcTime: 0,
        async mutationFn({deviceKey, routes, isCurrent}: DeleteRequest) {
            const id = toast.loading('Удаление маршрутов из анализатора…')
            const errors: string[] = []
            const deleted: number[] = []
            let uncertain = false
            let executionStarted = false
            try {
                for (const route of routes) {
                    if (!isCurrent()) return
                    const label = `№${route.number}${route.name ? ` «${route.name}»` : ''}`
                    let executing = false
                    try {
                        const arm = await std3300RouteDelete.prepare(deviceKey, route, isCurrent)
                        if (!isCurrent()) return
                        executing = true
                        executionStarted = true
                        const result = await std3300RouteDelete.execute(arm, isCurrent)
                        if (result.state === 'deleted') {
                            deleted.push(route.number)
                            continue
                        }
                        uncertain = result.state === 'uncertain'
                        errors.push(
                            `${label} — ${
                                result.reasons.join(', ') ||
                                (uncertain ? 'нет подтверждения удаления' : 'удаление отклонено')
                            }`,
                        )
                    } catch (error) {
                        if (error instanceof RequestContextChangedError) {
                            toast.dismiss(id)
                            return
                        }
                        uncertain = executing
                        const message =
                            error instanceof Error ? error.message : 'сбой обмена с анализатором'
                        errors.push(`${label} — ${message}`)
                    }
                    if (uncertain) break
                }
            } finally {
                if (executionStarted)
                    void client.invalidateQueries({queryKey: queryKeys.dataImport.bindingsRoot})
                if (!isCurrent()) toast.dismiss(id)
            }
            if (!isCurrent()) return
            const details =
                deleted.length && errors.length
                    ? [
                          ...errors,
                          `Удалены маршруты ${deleted.map((number) => `№${number}`).join(', ')}.`,
                      ]
                    : errors
            if (uncertain) {
                toast.warning('Результат удаления не определён', {
                    id,
                    description: [...details, 'Перечитайте список маршрутов в анализаторе.'].join(
                        ' ',
                    ),
                })
            } else if (errors.length) {
                toast.error(
                    deleted.length
                        ? 'Удалены не все выбранные маршруты'
                        : 'Не удалось удалить маршруты',
                    {
                        id,
                        description: details.join(' '),
                    },
                )
            } else {
                toast.success('Маршруты удалены из анализатора', {id})
            }
        },
    })

    return (routes: readonly DeviceInventoryRoute[], onStart: () => void) => {
        const operation = active.current
        if (
            !operation ||
            !deviceKey ||
            !sessionId ||
            !routes.length ||
            useSessionStore.getState().sessionId !== sessionId ||
            client.isMutating({mutationKey: queryKeys.dataImport.exchange, exact: true}) ||
            client.isMutating({mutationKey: queryKeys.dataImport.acquire, exact: true})
        )
            return
        const isCurrent = () =>
            active.current === operation && useSessionStore.getState().sessionId === sessionId
        mutate({deviceKey, routes, isCurrent})
        onStart()
    }
}
