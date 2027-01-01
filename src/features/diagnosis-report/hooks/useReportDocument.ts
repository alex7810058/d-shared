import {useMutation} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {getNatsErrorMessage, queryKeys} from '@/shared/api'

import {getProtocolFile} from '../api/protocol-api'
import type {ReportDraft} from '../model/report-template'

export type OpenProtocol = {
    url: string
    name: string
    runId: number
    reportId: number
    draft?: ReportDraft
}

type ResolveReport = (
    signal: AbortSignal,
) => Promise<{runId: number; reportId: number; draft?: ReportDraft} | null>

/** Отменяет ожидание при уходе с экрана и освобождает адрес PDF после закрытия. */
export function useReportDocument(uid: number) {
    const [document, setDocument] = useState<OpenProtocol | null>(null)
    const request = useRef<AbortController | null>(null)
    const prepare = useMutation({
        mutationKey: queryKeys.home.prepareProtocol(uid),
        retry: false,
        mutationFn: async ({resolve, signal}: {resolve: ResolveReport; signal: AbortSignal}) => {
            signal.throwIfAborted()
            const target = await resolve(signal)
            if (!target || signal.aborted) return
            const pdf = target.draft
                ? await getProtocolFile(target.runId, 0, signal, target.draft)
                : await getProtocolFile(target.runId, target.reportId, signal)
            if (!signal.aborted)
                setDocument({...target, url: URL.createObjectURL(pdf.blob), name: pdf.name})
        },
    })
    useEffect(() => () => request.current?.abort(), [])
    useEffect(() => {
        if (document) return () => URL.revokeObjectURL(document.url)
    }, [document])

    function reset() {
        request.current?.abort()
        request.current = null
        prepare.reset()
        setDocument(null)
    }

    async function open(resolve: ResolveReport) {
        if (request.current) return
        const controller = new AbortController()
        request.current = controller
        const toastId = toast.loading('Протокол формируется…')
        const dismissProgress = () => toast.dismiss(toastId)
        controller.signal.addEventListener('abort', dismissProgress, {once: true})
        try {
            await prepare.mutateAsync({resolve, signal: controller.signal})
        } catch (error) {
            if (!controller.signal.aborted)
                toast.error('Не удалось получить протокол', {
                    description: getNatsErrorMessage(error),
                })
        } finally {
            controller.signal.removeEventListener('abort', dismissProgress)
            if (!controller.signal.aborted) dismissProgress()
            if (request.current === controller) request.current = null
        }
    }

    return {document, pending: prepare.isPending, open, reset, close: () => setDocument(null)}
}
