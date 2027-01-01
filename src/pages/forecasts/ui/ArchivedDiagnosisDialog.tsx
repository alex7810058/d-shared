import type {RefObject} from 'react'

import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {useForecastArchive} from '../hooks/useForecastArchive'
import {ArchivedDiagnosisDetails} from './ArchivedDiagnosisDetails'
import {SavedFailureEstimatePanel} from './SavedFailureEstimatePanel'

export function ArchivedDiagnosisDialog({
    selected,
    diagnosis,
    triggerRef,
    onClose,
}: Pick<ReturnType<typeof useForecastArchive>, 'selected' | 'diagnosis'> & {
    triggerRef: RefObject<HTMLButtonElement | null>
    onClose: () => void
}) {
    return (
        <Dialog
            open={!!selected}
            onOpenChange={(open) => {
                if (!open) onClose()
            }}
        >
            <DialogContent
                className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] sm:max-w-4xl"
                onCloseAutoFocus={(event) => {
                    if (!triggerRef.current?.isConnected) return
                    event.preventDefault()
                    triggerRef.current.focus({preventScroll: true})
                }}
            >
                <DialogHeader>
                    <DialogTitle>Архивный диагноз</DialogTitle>
                    <DialogDescription>
                        {selected && <time dateTime={selected.date}>{selected.label}</time>}
                    </DialogDescription>
                </DialogHeader>
                {selected && (
                    <ScrollArea orientation="vertical" viewportClassName="[&>div]:block!">
                        <div className="space-y-3 p-1">
                            {selected.comment?.trim() && (
                                <section
                                    aria-label="Комментарий"
                                    className="shadow-panel max-w-148.5 space-y-1 rounded bg-white px-4 py-2"
                                >
                                    <h3 className="text-gray-70 text-xs">Комментарий</h3>
                                    <p className="text-sm wrap-anywhere whitespace-pre-wrap">
                                        {selected.comment}
                                    </p>
                                </section>
                            )}
                            {diagnosis.isPending ? (
                                <DataState tone="loading" title="Загрузка архивного диагноза" />
                            ) : diagnosis.isError && !diagnosis.data ? (
                                <DataState
                                    tone="error"
                                    title="Не удалось открыть архивный диагноз"
                                />
                            ) : diagnosis.data ? (
                                <>
                                    <SavedFailureEstimatePanel
                                        estimate={diagnosis.data.failureEstimate}
                                    />
                                    <ArchivedDiagnosisDetails diagnosis={diagnosis.data} />
                                </>
                            ) : null}
                        </div>
                    </ScrollArea>
                )}
            </DialogContent>
        </Dialog>
    )
}
