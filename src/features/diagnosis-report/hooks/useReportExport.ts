import {useMutation} from '@tanstack/react-query'
import {useEffect, useRef} from 'react'
import {toast} from 'sonner'

import {getNatsErrorMessage, queryKeys} from '@/shared/api'
import {downloadFile} from '@/shared/lib/download-file'

import {getProtocolFile, type ReportFormat} from '../api/protocol-api'
import type {OpenProtocol} from './useReportDocument'

/** Повторяет запрос для открытого результата и формы, включая несохранённый черновик. */
export function useReportExport(protocol: OpenProtocol) {
    const active = useRef<AbortController | null>(null)
    useEffect(() => () => active.current?.abort(), [])
    const {mutate, isPending, variables} = useMutation({
        mutationKey: queryKeys.exportProtocol,
        retry: false,
        mutationFn: async (format: Exclude<ReportFormat, 'pdf'>) => {
            const controller = new AbortController()
            active.current = controller
            try {
                const {runId, reportId, draft} = protocol
                const file = await getProtocolFile(
                    runId,
                    reportId,
                    controller.signal,
                    draft,
                    format,
                )
                if (controller.signal.aborted) return
                downloadFile({blob: file.blob, fileName: file.name})
            } catch (error) {
                if (!controller.signal.aborted)
                    toast.error('Не удалось сохранить ' + format.toUpperCase(), {
                        description: getNatsErrorMessage(error),
                    })
            } finally {
                active.current = null
            }
        },
    })
    return {save: mutate, pending: isPending ? variables : undefined}
}
