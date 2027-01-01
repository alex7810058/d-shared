import {useIsMutating, useMutation, useQueryClient} from '@tanstack/react-query'
import {useEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {acquireStd3300Route} from '../api/std3300-route-reception'
import type {ReceptionState, Std3300ReceptionReport, Std3300ReceptionTarget} from '../model/types'
import {getReceptionState} from '../utils/utils'

const acquisitionFilter = {mutationKey: queryKeys.dataImport.acquire, exact: true}
const exchangeFilter = {mutationKey: queryKeys.dataImport.exchange, exact: true}
type Result = {
    context: object
    state: ReceptionState
    report?: Std3300ReceptionReport
    error?: string
}

/** Сериализует явный приём в query cache и отделяет поздние ответы от текущего контекста. */
export function useReception(target: Std3300ReceptionTarget | undefined, contextKey: string) {
    // Новая идентичность не позволяет показать прежний ответ даже при возврате по Back.
    const context = useMemo(() => ({key: contextKey}), [contextKey])
    const serial = useRef(0)
    const queryClient = useQueryClient()
    const busy = useIsMutating(acquisitionFilter) + useIsMutating(exchangeFilter) > 0
    const mutation = useMutation({
        mutationKey: acquisitionFilter.mutationKey,
        mutationFn: acquireStd3300Route,
        retry: false,
        gcTime: 0,
    })
    const [result, setResult] = useState<Result | null>(null)
    const [showDetails, setShowDetails] = useState(false)
    useEffect(
        () => () => {
            serial.current += 1
        },
        [context],
    )

    async function receive() {
        if (
            !target ||
            queryClient.isMutating(acquisitionFilter) ||
            queryClient.isMutating(exchangeFilter)
        )
            return
        const requestId = ++serial.current
        setShowDetails(false)
        setResult({state: 'loading', context})
        const id = toast.loading('Идёт приём и сохранение СТД-3300…')
        try {
            const report = await mutation.mutateAsync(target)
            if (report.writePerformed) {
                void queryClient.invalidateQueries({queryKey: queryKeys.home.acousticPeriodsRoot})
                void queryClient.invalidateQueries({queryKey: queryKeys.home.acousticRecordsRoot})
            }
            if (serial.current === requestId) {
                const state = getReceptionState(report)
                setResult({state, report, context})
                if (state === 'ready')
                    toast.success(
                        report.writePerformed
                            ? 'Измерения СТД-3300 сохранены'
                            : 'Измерения СТД-3300 уже есть в базе',
                        {id},
                    )
                if (state === 'error') toast.error('Приём СТД-3300 не выполнен', {id})
                if (state === 'partial')
                    toast.warning('Сохранение полного комплекта не подтверждено', {id})
                if (state === 'empty') toast.warning('В задании нет измерений', {id})
            } else toast.dismiss(id)
        } catch (error) {
            if (serial.current === requestId) {
                setResult({
                    state: 'error',
                    context,
                    error: error instanceof Error ? error.message : undefined,
                })
                toast.error('Приём СТД-3300 не подтверждён', {id})
            } else toast.dismiss(id)
        }
    }
    const current = result?.context === context ? result : null
    return {
        state: current?.state ?? 'idle',
        report: current?.report,
        error: current?.error,
        busy,
        showDetails: !!current && showDetails,
        receive,
        toggleDetails: () => setShowDetails((value) => !value),
    }
}
