import {useCallback, useRef} from 'react'

import {isPartialDiagnosisHistory} from '@/entities/diagnosis'
import {DataState} from '@/shared/ui/data-state'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {useForecastArchive} from '../hooks/useForecastArchive'
import type {useForecastForDate} from '../hooks/useForecastForDate'
import {ArchivedDiagnosisDialog} from './ArchivedDiagnosisDialog'
import {ForecastDiagnosisRow} from './ForecastDiagnosisRow'

export function ForecastArchive({
    uid,
    diagnosticRouteId,
    setActive,
    pending,
}: {
    uid: number
    diagnosticRouteId: number | undefined
    setActive: ReturnType<typeof useForecastForDate>['setActive']
    pending: boolean
}) {
    const {history, runs, selected, setSelectedId, diagnosis} = useForecastArchive(
        uid,
        diagnosticRouteId,
    )
    const diagnosisTrigger = useRef<HTMLButtonElement>(null)

    function openDiagnosis(id: number, trigger: HTMLButtonElement) {
        diagnosisTrigger.current = trigger
        setSelectedId(id)
    }

    const historyViewport = useCallback((viewport: HTMLDivElement | null) => {
        if (!viewport) return

        const scrollHistory = (event: WheelEvent) => {
            if (event.ctrlKey || event.defaultPrevented) return

            const horizontalDelta = event.deltaX || event.deltaY
            if (!horizontalDelta) return

            const distance =
                event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientWidth : 1
            const previous = viewport.scrollLeft
            viewport.scrollLeft += horizontalDelta * distance
            if (viewport.scrollLeft !== previous) event.preventDefault()
        }

        viewport.addEventListener('wheel', scrollHistory, {passive: false})
        return () => viewport.removeEventListener('wheel', scrollHistory)
    }, [])
    return (
        <>
            <section aria-labelledby="forecast-history-heading" className="@container min-w-0">
                <div className="flex min-h-11 flex-wrap items-center gap-x-6 gap-y-1 px-2">
                    <h2 id="forecast-history-heading" className="text-xl leading-7 font-medium">
                        Даты диагнозов
                    </h2>
                </div>
                {history.isPending ? (
                    <DataState tone="loading" title="Загрузка истории диагнозов" />
                ) : history.isError && !history.data ? (
                    <DataState tone="error" title="Не удалось загрузить историю диагнозов" />
                ) : !runs.length ? (
                    <DataState title="Сохранённые диагнозы не найдены" />
                ) : (
                    <>
                        {isPartialDiagnosisHistory(history.data) && (
                            <DataState tone="partial" title="Показаны последние 500 диагнозов" />
                        )}
                        <ScrollArea
                            orientation="horizontal"
                            type="always"
                            viewportRef={historyViewport}
                            className="**:data-[slot=scroll-area-scrollbar]:bg-gray-5 **:data-[slot=scroll-area-thumb]:bg-gray-30 pb-5 **:data-[slot=scroll-area-scrollbar]:z-20 **:data-[slot=scroll-area-scrollbar]:h-3"
                        >
                            <ul className="grid auto-cols-[min(100%,15.5rem)] grid-flow-col grid-rows-[repeat(6,auto)] gap-x-6 @min-[50rem]:auto-cols-[calc((100%-3rem)/3)]">
                                {runs.map((run) => (
                                    <ForecastDiagnosisRow
                                        key={run.id}
                                        run={run}
                                        pending={pending || !diagnosticRouteId}
                                        onActive={setActive}
                                        onOpen={openDiagnosis}
                                    />
                                ))}
                            </ul>
                        </ScrollArea>
                    </>
                )}
            </section>
            <ArchivedDiagnosisDialog
                selected={selected}
                diagnosis={diagnosis}
                triggerRef={diagnosisTrigger}
                onClose={() => setSelectedId(null)}
            />
        </>
    )
}
