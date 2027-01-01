import {useRef, useState} from 'react'

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {DiagnosisParameter} from '../model/diagnosis'
import {DiagnosisParameterTable} from './DiagnosisParameterTable'
import {ParameterInfoDialog} from './ParameterInfoDialog'

export function DiagnosisParametersDialog({
    number,
    parameters,
    incomplete,
    close,
    label,
    notice,
    open,
}: {
    number: number | null
    parameters: DiagnosisParameter[]
    incomplete: boolean
    close: () => void
    label?: string
    notice?: string
    open?: boolean
}) {
    const [selected, setSelected] = useState<DiagnosisParameter | null>(null)
    const origin = useRef<HTMLElement | null>(null)
    return (
        <>
            <Dialog
                open={open ?? number !== null}
                onOpenChange={(open) => {
                    if (!open) close()
                }}
            >
                <DialogContent
                    className="gap-2 *:data-[slot=dialog-close]:top-3 sm:max-w-132"
                    onEscapeKeyDown={(event) => {
                        // Radix обрабатывает Esc на document раньше редактора значения или уставки.
                        if (
                            event.target instanceof HTMLInputElement &&
                            event.target.inputMode === 'decimal'
                        )
                            event.preventDefault()
                    }}
                    onOpenAutoFocus={() => {
                        const element = document.activeElement
                        origin.current =
                            element instanceof HTMLElement && element.closest('[role="dialog"]')
                                ? element
                                : null
                    }}
                    onCloseAutoFocus={(event) => {
                        if (!origin.current?.isConnected) return
                        event.preventDefault()
                        origin.current.focus()
                    }}
                >
                    <DialogHeader>
                        <DialogTitle className="min-h-12 py-2 text-base leading-6">
                            Диагностические параметры
                        </DialogTitle>
                        <DialogDescription className="sr-only">
                            {label ?? `Опора ${number}`}. Параметры выбранного диагноза.
                        </DialogDescription>
                    </DialogHeader>
                    {label && <p className="text-sm font-medium">{label}</p>}
                    {notice && (
                        <output className="text-muted-foreground block text-xs leading-4">
                            {notice}
                        </output>
                    )}
                    {incomplete && (
                        <p className="text-muted-foreground text-xs leading-4">
                            В этой записи доступны только параметры связанных дефектов; полный
                            список не сохранён.
                        </p>
                    )}
                    <ScrollArea className="max-h-[min(224px,55vh)]">
                        {parameters.length ? (
                            <DiagnosisParameterTable
                                parameters={parameters}
                                onSelect={setSelected}
                                compact
                            />
                        ) : (
                            <p className="text-muted-foreground py-4 text-sm">
                                {label
                                    ? 'Параметры выбранной детали не найдены.'
                                    : 'Параметры этой опоры отсутствуют.'}
                            </p>
                        )}
                    </ScrollArea>
                </DialogContent>
            </Dialog>
            <ParameterInfoDialog parameter={selected} close={() => setSelected(null)} />
        </>
    )
}
