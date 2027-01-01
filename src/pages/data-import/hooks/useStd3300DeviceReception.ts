import {useIsMutating, useMutation, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {routeExchangeRepository} from '../api/route-exchange-repository'
import {
    acquireStd3300DeviceRoutes,
    type Std3300DeviceReceptionInput,
    type Std3300DeviceReceptionReport,
} from '../api/std3300-device-reception'
import type {Std3300ReceptionPreviewCapture} from '../api/std3300-reception-preview'
import type {RouteInventoryResult} from '../model/route-exchange'
import {getStd3300DeviceReceptionState} from '../utils/std3300-device-reception'

const acquisitionFilter = {mutationKey: queryKeys.dataImport.acquire, exact: true}
const exchangeFilter = {mutationKey: queryKeys.dataImport.exchange, exact: true}
type Selection = {
    context: object
    inventory?: RouteInventoryResult
    selected: ReadonlySet<number>
}

const loadingMessage = 'Идёт приём и сохранение СТД-3300…'
const successMessages = {
    saved: 'Измерения СТД-3300 сохранены',
    existing: 'Измерения СТД-3300 уже есть в базе',
    read: 'Измерения СТД-3300 получены',
}

/** Открывает список памяти и выполняет приём в контексте прибора, независимо от дерева агрегатов. */
export function useStd3300DeviceReception(
    analyzerId: string | undefined,
    deviceKey: string | undefined,
    active: boolean,
    packet: {
        supported: boolean
        usePacket: boolean
        replaceArchive: boolean
        startReception: () => void
        onReceived: (
            report: Std3300DeviceReceptionReport,
            autoUnpack: boolean,
            replaceArchive: boolean,
        ) => Promise<void>
    },
) {
    const client = useQueryClient()
    const busy = useIsMutating(acquisitionFilter) + useIsMutating(exchangeFilter) > 0
    // Чтение списка участвует в блокировке обмена без обновления кэша архива.
    const inventoryMutation = useMutation({
        mutationKey: exchangeFilter.mutationKey,
        mutationFn: (key: string) =>
            routeExchangeRepository.readInventory({family: 'STD3300', deviceKey: key}),
        retry: false,
        gcTime: 0,
    })
    const receiveMutation = useMutation({
        mutationKey: acquisitionFilter.mutationKey,
        mutationFn: acquireStd3300DeviceRoutes,
        onSuccess(report, input) {
            const state = getStd3300DeviceReceptionState(report)
            if (
                state === 'saved' ||
                (input.persist && (state === 'error' || state === 'partial'))
            ) {
                invalidateAcousticData()
            }
        },
        onError(_error, input) {
            if (input.persist) invalidateAcousticData()
        },
        retry: false,
        gcTime: 0,
    })
    const context = useMemo(
        () => ({analyzerId, deviceKey, active}),
        [analyzerId, deviceKey, active],
    )
    const [preview, setPreview] = useState<{
        analyzerId: string | undefined
        capture: Std3300ReceptionPreviewCapture
    } | null>(null)
    const serial = useRef(0)
    const [selection, setSelection] = useState<Selection | null>(null)
    const [persist, setPersist] = useState(true)
    const [loadParameters, setLoadParameters] = useState(true)
    useLayoutEffect(
        () => () => {
            serial.current += 1
        },
        [context],
    )
    const dialog = selection?.context === context ? selection : null
    const canOpen = active && !!deviceKey && !busy
    const routeGuards = (dialog?.inventory?.routes ?? []).flatMap((route) =>
        dialog?.selected.has(route.number) && route.routeInfoSemanticSha256
            ? [
                  {
                      sourceRouteNumber: route.number,
                      routeInfoSemanticSha256: route.routeInfoSemanticSha256,
                  },
              ]
            : [],
    )
    const canReceive = canOpen && dialog?.inventory?.state === 'ready' && routeGuards.length > 0

    function isDeviceBusy() {
        return !!(client.isMutating(acquisitionFilter) || client.isMutating(exchangeFilter))
    }

    async function open() {
        if (!canOpen || !deviceKey || isDeviceBusy()) return
        const requestId = ++serial.current
        const next = {context, selected: new Set<number>()}
        setSelection(next)
        try {
            const inventory = await inventoryMutation.mutateAsync(deviceKey)
            if (requestId !== serial.current) return
            const description = inventory.reasons.join('\n') || undefined
            setSelection(
                inventory.routes && inventory.state !== 'error' ? {...next, inventory} : null,
            )
            if (inventory.state === 'error') {
                toast.error('Не удалось прочитать список маршрутов', {description})
            } else if (inventory.state === 'partial') {
                toast.warning('Список маршрутов получен не полностью', {description})
            } else if (inventory.routes?.some((route) => !route.routeInfoSemanticSha256)) {
                toast.warning('Часть заданий недоступна для выбора', {
                    description: 'Для этих заданий не получены данные для проверки.',
                })
            }
        } catch (error) {
            if (requestId !== serial.current) return
            setSelection(null)
            toast.error('Не удалось прочитать список маршрутов', {
                description: error instanceof Error ? error.message : undefined,
            })
        }
    }

    function close() {
        serial.current += 1
        setSelection(null)
    }

    function toggle(number: number, checked: boolean) {
        setSelection((previous) => {
            if (!previous || previous.context !== context) return previous
            const selected = new Set(previous.selected)
            if (checked) selected.add(number)
            else selected.delete(number)
            return {...previous, selected}
        })
    }

    async function receive() {
        if (!canReceive || !deviceKey || isDeviceBusy()) return
        const requestId = ++serial.current
        const replaceArchive = packet.supported && persist && packet.replaceArchive
        const stage = packet.supported && (packet.usePacket || !persist || replaceArchive)
        const input: Std3300DeviceReceptionInput = {
            deviceKey,
            routeGuards,
            persist: persist && !stage,
            loadParameters,
            ...(stage ? {stage: true} : {}),
            ...(replaceArchive ? {replaceArchive: true} : {}),
        }
        packet.startReception()
        setPreview(null)
        setSelection(null)
        const id = toast.loading(input.persist ? loadingMessage : 'Идёт приём СТД-3300…')
        try {
            const report = await receiveMutation.mutateAsync(input)
            const references = report.results.flatMap(({preview}) => (preview ? [preview] : []))
            const capture = references.length
                ? {
                      deviceKey,
                      hubUid: report.hubUid,
                      references,
                      incomplete: report.previewIncomplete === true,
                  }
                : undefined
            if (capture) setPreview({analyzerId, capture})
            if (requestId !== serial.current) {
                toast.dismiss(id)
                if (stage && report.packet) await packet.onReceived(report, persist, replaceArchive)
                return
            }
            const state = getStd3300DeviceReceptionState(report)
            if (state === 'error' || state === 'partial') {
                const reasons = report.results.flatMap(({sourceRouteNumbers, blockReasons}) =>
                    blockReasons.map((reason) => `№ ${sourceRouteNumbers.join(', ')}. ${reason}`),
                )
                const description = [...new Set(reasons)].join('\n') || undefined
                if (state === 'error')
                    toast.error('Приём СТД-3300 не подтверждён', {id, description})
                else toast.warning('Приём завершён частично', {id, description})
            } else if (state === 'empty') toast.warning('В выбранных заданиях нет измерений', {id})
            else toast.success(successMessages[state], {id})
            if (report.previewIncomplete && !references.length)
                toast.warning('Принятые записи СТД-3300 недоступны для просмотра')
            if (stage) await packet.onReceived(report, persist, replaceArchive)
        } catch (error) {
            if (requestId !== serial.current) {
                toast.dismiss(id)
                return
            }
            toast.error('Приём СТД-3300 не подтверждён', {
                id,
                description: error instanceof Error ? error.message : undefined,
            })
        }
    }

    function invalidateAcousticData() {
        void client.invalidateQueries({queryKey: queryKeys.home.acousticPeriodsRoot})
        void client.invalidateQueries({queryKey: queryKeys.home.acousticRecordsRoot})
    }

    return {
        busy,
        canOpen,
        canReceive,
        preview:
            preview &&
            preview.analyzerId === analyzerId &&
            (!deviceKey || preview.capture.deviceKey === deviceKey)
                ? preview.capture
                : undefined,
        dialog,
        persist,
        setPersist,
        loadParameters,
        setLoadParameters,
        open,
        close,
        toggle,
        receive,
    }
}
