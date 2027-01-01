import {useIsMutating, useMutation, useQueryClient} from '@tanstack/react-query'
import {useEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {acquireAttachedStd500Route} from '../api/std500-route-acquisition'
import {waitForStdUsbDiscovery} from './useStdUsbDiscovery'

const acquisitionFilter = {mutationKey: queryKeys.dataImport.acquire, exact: true}
const exchangeFilter = {mutationKey: queryKeys.dataImport.exchange, exact: true}

/** Принимает измерения подключённого СТД-500 и отсеивает ответы прежнего контекста. */
export function useStd500Snapshot(enabled: boolean) {
    const client = useQueryClient()
    const busy = useIsMutating(acquisitionFilter) + useIsMutating(exchangeFilter) > 0
    const serial = useRef(0)
    const context = useMemo(() => ({enabled}), [enabled])
    const [includeSignal, setIncludeSignal] = useState(true)
    const [showReport, setShowReport] = useState(false)
    const [result, setResult] = useState<{
        context: object
        report: Awaited<ReturnType<typeof acquireAttachedStd500Route>>
    } | null>(null)
    const mutation = useMutation({
        mutationKey: acquisitionFilter.mutationKey,
        mutationFn: async ({signal, id}: {signal: boolean; id: number}) => {
            await waitForStdUsbDiscovery(client, 'СТД-500')
            return id === serial.current ? acquireAttachedStd500Route(signal) : null
        },
        retry: false,
        gcTime: 0,
    })
    useEffect(
        () => () => {
            serial.current++
        },
        [context],
    )
    async function receive(onReceived: () => void) {
        if (!enabled || client.isMutating(acquisitionFilter) || client.isMutating(exchangeFilter))
            return
        const id = ++serial.current
        const loadingToast = toast.loading('Идёт приём и сохранение СТД-500…')
        try {
            const report = await mutation.mutateAsync({signal: includeSignal, id})
            if (report && id === serial.current) {
                onReceived()
                setResult({context, report})
                setShowReport(false)
                if (report.deviceReport?.persistencePerformed === true)
                    toast.success('Измерения сохранены.', {
                        id: loadingToast,
                    })
                else
                    toast.warning('Сохранение новых измерений не подтверждено.', {
                        id: loadingToast,
                        description: 'Возможно, эти измерения уже сохранены.',
                    })
            } else toast.dismiss(loadingToast)
        } catch (error) {
            if (id === serial.current)
                toast.error('Ошибка считывания СТД-500', {
                    id: loadingToast,
                    description:
                        (error instanceof Error
                            ? error.message
                            : 'Проверьте соединение с прибором.') + ' Сохранение не подтверждено.',
                })
            else toast.dismiss(loadingToast)
        }
    }
    return {
        report: result?.context === context ? result.report : null,
        showReport,
        busy,
        includeSignal,
        setIncludeSignal,
        receive,
        openReport: () => setShowReport(true),
        close: () => setShowReport(false),
        clear: () => setResult(null),
    }
}
