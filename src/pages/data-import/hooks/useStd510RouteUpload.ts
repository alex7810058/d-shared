import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys, RequestContextChangedError} from '@/shared/api'

import {discoverStd510} from '../api/std510-hub-discovery'
import {
    std510RouteExchange,
    type Std510PreparedRoute,
    type Std510RouteSelection,
} from '../api/std510-route-exchange'
import {getStdRouteSelections} from '../utils/utils'
import {waitForStdUsbDiscovery} from './useStdUsbDiscovery'

type Inventory = Awaited<ReturnType<typeof std510RouteExchange.inventory>>
const lockKey = queryKeys.dataImport.writeLock('STD510', null)
const uncertainMessage = 'Результат записи не подтверждён. Проверьте каталог прибора.'
type ExchangeNotice = {id: ReturnType<typeof toast.loading>}

async function findHub(notice: ExchangeNotice) {
    const result = await discoverStd510()
    if (result.ready && result.hubUid) return result.hubUid
    toast.warning(
        result.connectionStatus === 'DISCONNECTED'
            ? 'Анализатор не подключён'
            : 'Не удалось установить связь с анализатором',
        notice,
    )
    return null
}

/** Управляет подготовкой, подтверждением и записью задания на выбранном Hub. */
export function useStd510RouteUpload(
    entries: readonly Std510RouteSelection[],
    routeName: string,
    sensitivity: number | undefined,
) {
    const client = useQueryClient()
    const {data: lockedHub} = useQuery<string | null>({
        queryKey: lockKey,
        queryFn: () => null,
        initialData: null,
        enabled: false,
        gcTime: Infinity,
    })
    const request = useMutation({
        mutationKey: queryKeys.dataImport.exchange,
        mutationFn: (action: () => Promise<void>) => action(),
        retry: false,
        gcTime: 0,
    })
    const [prepared, setPrepared] = useState<{plan: Std510PreparedRoute; scope: object} | null>(
        null,
    )
    const [inventory, setInventory] = useState<Inventory | null>(null)
    const context = useRef<object | null>(null)
    const lastNotice = useRef<ExchangeNotice | null>(null)
    const selections = getStdRouteSelections(entries)
    const composition = JSON.stringify(selections)
    const name = routeName.trim()
    const scope = useMemo(
        () => ({composition, name, sensitivity}),
        [composition, name, sensitivity],
    )
    useLayoutEffect(() => {
        context.current = scope
        return () => {
            context.current = null
        }
    }, [scope])
    const access = () =>
        client.isMutating({mutationKey: queryKeys.dataImport.exchange, exact: true}) === 0 &&
        client.isMutating({mutationKey: queryKeys.dataImport.acquire, exact: true}) === 0
    const currentPlan = prepared?.scope === scope ? prepared.plan : null

    function run(
        title: string,
        errorMessage: string,
        action: (notice: ExchangeNotice) => Promise<void>,
    ) {
        if (!access()) return
        if (lastNotice.current) toast.dismiss(lastNotice.current.id)
        const notice = {id: toast.loading(title)}
        lastNotice.current = notice
        request.mutate(async () => {
            try {
                await waitForStdUsbDiscovery(client, 'СТД-510')
                if (scope !== context.current) return void toast.dismiss(notice.id)
                await action(notice)
            } catch (error) {
                toast.error(errorMessage, {
                    ...notice,
                    description: error instanceof Error ? error.message : undefined,
                })
            }
        })
    }

    function prepare() {
        const [first, ...rest] = selections
        if (!first || !name || sensitivity === undefined || client.getQueryData(lockKey)) return
        const source = rest.length ? {selections} : first
        run(
            'Подготовка передачи…',
            'Не удалось подготовить маршрут для передачи',
            async (notice) => {
                setPrepared(null)
                const hubUid = await findHub(notice)
                if (!hubUid) return
                if (scope !== context.current) {
                    toast.dismiss(notice.id)
                    return
                }
                const plan = await std510RouteExchange.prepare({
                    ...source,
                    routeName: name,
                    hubUid,
                    ...(sensitivity === 0 ? {} : {sensitivity}),
                })
                toast.dismiss(notice.id)
                if (scope === context.current) setPrepared({plan, scope})
            },
        )
    }

    function execute() {
        if (!currentPlan || client.getQueryData(lockKey)) return
        run('Запись маршрута в анализатор…', uncertainMessage, async (notice) => {
            setPrepared(null)
            setInventory(null)
            client.setQueryData(lockKey, currentPlan.input.hubUid)
            try {
                const result = await std510RouteExchange.execute(
                    currentPlan,
                    () => scope === context.current,
                )
                if (result.state !== 'uncertain') client.setQueryData(lockKey, null)
                if (result.state === 'ready') {
                    toast.success('Маршрут записан в анализатор.', {
                        ...notice,
                        description: `Подтверждено точек: ${result.pointCount} из ${result.pointCount}.`,
                    })
                    return
                }
                if (result.state === 'uncertain') {
                    const description =
                        result.acknowledged === undefined || result.expected === undefined
                            ? undefined
                            : `Подтверждено точек: ${result.acknowledged} из ${result.expected}.`
                    toast.warning(uncertainMessage, {...notice, description, duration: Infinity})
                } else toast.error('Сервер подтвердил, что маршрут не записан.', notice)
            } catch (error) {
                if (error instanceof RequestContextChangedError) {
                    client.setQueryData(lockKey, null)
                    toast.dismiss(notice.id)
                    return
                }
                toast.warning(uncertainMessage, {...notice, duration: Infinity})
            }
        })
    }

    function read() {
        run('Чтение списка маршрутов…', 'Не удалось прочитать список маршрутов', async (notice) => {
            setInventory(null)
            const hubUid = client.getQueryData<string | null>(lockKey) ?? (await findHub(notice))
            if (!hubUid) return
            const routes = await std510RouteExchange.inventory(hubUid)
            setInventory(routes)
            if (routes.length) toast.success('Список маршрутов получен из анализатора', notice)
            else toast.warning('В анализаторе нет маршрутов', notice)
        })
    }

    return {
        busy: request.isPending,
        canPrepare:
            selections.length > 0 &&
            !!name &&
            sensitivity !== undefined &&
            !lockedHub &&
            !request.isPending,
        prepared: currentPlan,
        inventory,
        prepare,
        execute,
        read,
        cancel: () => setPrepared(null),
    }
}
