import {useMutation, useQueryClient} from '@tanstack/react-query'
import {FileSearch, Printer, Download} from 'lucide-react'
import {useRef, useState, useEffect} from 'react'
import {toast} from 'sonner'

import {getProtocolPdf, resolveReportId} from '@/pages/home'
import {getNatsErrorMessage, queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'

import {orderSnapshot, type Work} from '../api/orders'
import {Action, Window} from './OrderControls'

export function OrderPdf({
    uid,
    runId,
    works,
    disabled,
}: {
    uid: number
    runId: number
    works: Work[]
    disabled: boolean
}) {
    const client = useQueryClient()
    return (
        <OrderDocument
            title="Наряд на ремонт"
            description={
                works.length ? 'Документ по выбранному диагнозу' : 'В наряде нет ремонтных работ'
            }
            disabled={disabled}
            mutationKey={queryKeys.orders.pdf(uid, runId)}
            generate={async (signal: AbortSignal) => {
                const template = await resolveReportId(uid)
                signal.throwIfAborted()
                return getProtocolPdf(runId, template, signal, undefined, {
                    uid,
                    expected: orderSnapshot(works),
                })
            }}
            beforeOpen={() => {
                if (!works.length) toast.warning('В наряде нет ремонтных работ')
            }}
            changed={() =>
                void client.invalidateQueries({queryKey: queryKeys.orders.jobs(uid, runId)})
            }
        />
    )
}

/** Показывает PDF, освобождает его адрес и отменяет ожидание при смене наряда. */
export function OrderDocument({
    title,
    description,
    disabled,
    mutationKey,
    generate,
    changed,
    beforeOpen,
}: {
    title: string
    description: string
    disabled: boolean
    mutationKey: readonly unknown[]
    generate: (signal: AbortSignal) => Promise<{name: string; blob: Blob}>
    changed: () => void
    beforeOpen?: () => void
}) {
    const frame = useRef<HTMLIFrameElement>(null)
    const request = useRef<AbortController | null>(null)
    const [pdf, show] = useState<{url: string; name: string}>()
    useEffect(() => () => request.current?.abort(), [])
    useEffect(() => {
        if (pdf) return () => URL.revokeObjectURL(pdf.url)
    }, [pdf])
    const prepare = useMutation({mutationKey, retry: false, mutationFn: generate})
    function open() {
        beforeOpen?.()
        const controller = new AbortController()
        request.current = controller
        prepare.mutate(controller.signal, {
            onSuccess: (file) => show({url: URL.createObjectURL(file.blob), name: file.name}),
            onError: (err) => {
                const description = getNatsErrorMessage(err)
                if (description.includes('DIAES_REPAIR_JOBS_CHANGED')) {
                    toast.warning('Состав работ изменился. Проверьте перечень и повторите печать.')
                    changed()
                } else if (
                    description.includes('INSPECTION_ORDER_CHANGED') ||
                    description.includes('REPAIR_LIST_CHANGED')
                ) {
                    toast.warning('Список изменился. Проверьте его и повторите печать.')
                    changed()
                } else toast.error('Не удалось сформировать наряд', {description})
            },
        })
    }
    function print() {
        try {
            frame.current?.contentWindow?.print()
        } catch {
            toast.warning('Используйте кнопку печати в окне PDF')
        }
    }
    return (
        <>
            <Action
                variant="outline"
                size="sm"
                className="border-primary text-primary bg-white"
                tip="Предварительный просмотр наряда"
                disabled={disabled || prepare.isPending}
                onClick={open}
            >
                <FileSearch />
                {prepare.isPending ? 'Формирование…' : 'Просмотр и печать'}
            </Action>
            {pdf && (
                <Window wide title={title} description={description} close={() => show(undefined)}>
                    <iframe
                        title={`${title}, PDF`}
                        ref={frame}
                        src={pdf.url}
                        className="h-[65vh] w-full rounded border"
                    />
                    <div className="flex justify-end gap-3">
                        <Button asChild variant="outline">
                            <a href={pdf.url} download={pdf.name}>
                                <Download />
                                Сохранить PDF
                            </a>
                        </Button>
                        <Action variant="default" tip="Печать" onClick={print}>
                            <Printer />
                            Печать
                        </Action>
                    </div>
                </Window>
            )}
        </>
    )
}
