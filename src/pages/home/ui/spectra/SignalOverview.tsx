import {useMemo, type ReactNode} from 'react'
import {createPortal} from 'react-dom'

import {
    type SpectraEntry,
    describeAcousticPeriod,
    describeAcousticRecord,
    spectrumAmplitudeUnit,
} from '@/features/measurement-selection'
import {cn} from '@/shared/lib/utils'
import {ResizableHandle, ResizablePanel, ResizablePanelGroup} from '@/shared/ui/resizable'

import {useSignalCycle} from '../../hooks/useSignalCycle'
import {useSignalPlotRows, type SignalPlotRow} from '../../hooks/useSignalPlotRows'
import {useSpectrumMarkers, type SpectrumMarkers} from '../../hooks/useSpectrumMarkers'
import {useSpectrumScales, type SpectrumScales} from '../../hooks/useSpectrumScales'
import {useSpectrumSelectionShortcuts} from '../../hooks/useSpectrumSelectionShortcuts'
import type {SignalGroupShortcuts} from '../../model/spectra'
import {isSignalVector} from '../../utils/utils'
import {AcousticChartHelp} from './AcousticChartHelp'
import {AcousticChartReset} from './AcousticChartReset'
import {SpectrumChart} from './SpectrumChart'
import {SpectrumLegend} from './SpectrumLegend'
import {SpectrumSidePanel} from './SpectrumSidePanel'

const labels = {upper: 'Маркер сигнала', lower: 'Маркер выбранных сигналов'}

function getCurves(rows: SignalPlotRow[], axisUnit: string | undefined) {
    return rows.flatMap(({entry, data, color}) =>
        data && data.axisUnit === axisUnit && data.amplitudes.some(Number.isFinite)
            ? [{key: entry.key, series: data, color}]
            : [],
    )
}

function getLegendRows(rows: SignalPlotRow[], axisUnit: string | undefined) {
    return rows.map(({entry, color, data, error, isPending}) => ({
        key: entry.key,
        entry,
        color,
        label: `${entry.aggregateName} · ${describeAcousticPeriod(entry.period)} · ${describeAcousticRecord(entry)}`,
        status: isPending
            ? 'Загрузка…'
            : error
              ? 'Не удалось загрузить сигнал'
              : !data || !data.amplitudes.some(Number.isFinite)
                ? 'В записи нет отсчётов для графика'
                : data.axisUnit !== axisUnit
                  ? `Другая ось: ${data.axisUnit === 'sample' ? 'номера отсчётов' : 'время, мс'}`
                  : undefined,
    }))
}

/** Отображает активный сигнал и совместимые записи на общем графике. */
export function SignalOverview({
    visible,
    helpSlot,
    resetSlot,
    onRestoreChartFocus,
    entries,
    activeEntry,
    onSelectEntry,
    onToggleLegend,
    legendId,
    legendOpen,
    renderActive,
}: {
    visible: boolean
    helpSlot?: HTMLSpanElement | null
    resetSlot?: HTMLSpanElement | null
    onRestoreChartFocus?: () => void
    entries: SpectraEntry[]
    activeEntry: SpectraEntry
    onSelectEntry: (key: string) => void
    onToggleLegend: () => void
    legendId: string
    legendOpen: boolean
    renderActive: (
        markers: SpectrumMarkers,
        color: string | undefined,
        scales: SpectrumScales,
        hasOverview: boolean,
        cycleMs: number | undefined,
        groupShortcuts?: SignalGroupShortcuts,
    ) => ReactNode
}) {
    const signals = useMemo(() => entries.filter(isSignalVector), [entries])
    const hasOverview = signals.length > 1
    const rows = useSignalPlotRows(signals)
    const activeKey = activeEntry.key
    const cycleMs = useSignalCycle(activeEntry, rows)
    const active = rows.find(({entry}) => entry.key === activeKey)
    const axisUnit = active?.data?.axisUnit ?? rows.find(({data}) => data)?.data?.axisUnit
    const unit = active?.entry ? spectrumAmplitudeUnit(active.entry) : undefined
    // oxlint-disable-next-line react/preserve-manual-memoization -- Ряды запроса не изменяются; стабильная ссылка сохраняет масштаб графика.
    const curves = useMemo(() => getCurves(rows, axisUnit), [rows, axisUnit])
    const primary = curves.find(({key}) => key === activeKey) ?? curves[0]
    const others = useMemo(() => curves.filter(({key}) => key !== primary?.key), [curves, primary])
    const timeMarkers = useSpectrumMarkers(axisUnit === 'ms' ? primary?.series.origin : undefined)
    const sampleMarkers = useSpectrumMarkers(
        axisUnit === 'sample' ? primary?.series.origin : undefined,
    )
    const timeScales = useSpectrumScales()
    const sampleScales = useSpectrumScales()
    const markers = axisUnit === 'sample' ? sampleMarkers : timeMarkers
    const scales = axisUnit === 'sample' ? sampleScales : timeScales
    const groupShortcuts = hasOverview
        ? {
              switchChart: Boolean(active?.data?.amplitudes.some(Number.isFinite) && primary),
              selectCurve: curves.length > 1,
          }
        : undefined
    const {container, handleKeyDown, selectEntry} = useSpectrumSelectionShortcuts(
        curves,
        signals,
        activeKey,
        onSelectEntry,
        onToggleLegend,
        labels,
    )

    return (
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Клавиши действуют при фокусе графиков внутри группы.
        <div
            ref={container}
            onKeyDown={hasOverview ? handleKeyDown : undefined}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Группа объединяет графики и легенду.
            role="group"
            aria-label={hasOverview ? 'Просмотр выбранных сигналов' : 'Просмотр сигнала'}
            className={cn(
                'grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] @min-[64rem]:grid-rows-[1fr]',
                hasOverview && 'mt-3',
                hasOverview &&
                    legendOpen &&
                    'gap-3 @min-[64rem]:grid-cols-[minmax(0,1fr)_16.25rem]',
            )}
        >
            {resetSlot && primary && (
                <AcousticChartReset
                    slot={resetSlot}
                    markers={markers}
                    scales={scales}
                    onRestoreFocus={onRestoreChartFocus}
                />
            )}
            {helpSlot &&
                primary &&
                createPortal(
                    <AcousticChartHelp
                        canZoom={curves.some(
                            ({series}) =>
                                series.amplitudes.length > 1 ||
                                series.origin !== primary.series.origin,
                        )}
                        group={groupShortcuts}
                    />,
                    helpSlot,
                )}
            <div className={cn('min-h-[27rem] min-w-0', hasOverview && 'max-sm:min-h-[42rem]')}>
                <ResizablePanelGroup orientation="vertical" disabled={!visible || !hasOverview}>
                    <ResizablePanel
                        defaultSize={hasOverview ? '46.6667vh' : undefined}
                        groupResizeBehavior="preserve-pixel-size"
                        minSize={hasOverview ? '14rem' : undefined}
                    >
                        {renderActive(
                            markers,
                            active?.color,
                            scales,
                            hasOverview,
                            cycleMs,
                            groupShortcuts,
                        )}
                    </ResizablePanel>
                    {hasOverview && (
                        <>
                            <ResizableHandle
                                withHandle
                                aria-label="Размер графиков"
                                className="my-1"
                            />
                            <ResizablePanel minSize="12rem">
                                <figure
                                    aria-label="График выбранных сигналов"
                                    className="border-gray-10 flex h-full min-h-0 min-w-0 flex-col gap-1 overflow-auto rounded border p-2"
                                >
                                    <figcaption className="px-1 text-sm">
                                        Выбранные сигналы
                                    </figcaption>
                                    {primary && (
                                        <SpectrumChart
                                            series={primary.series}
                                            signalCurves={others}
                                            signalGroupShortcuts={groupShortcuts}
                                            color={primary.color}
                                            recordName="выбранных сигналов"
                                            amplitudeLabel={
                                                unit ? `Амплитуда, ${unit}` : 'Амплитуда'
                                            }
                                            unit={unit}
                                            isSignal
                                            fillPanel
                                            linkedMarkers={markers}
                                            scales={scales}
                                        />
                                    )}
                                </figure>
                            </ResizablePanel>
                        </>
                    )}
                </ResizablePanelGroup>
            </div>
            {hasOverview && (
                <div hidden={!legendOpen} className="min-w-0">
                    <SpectrumSidePanel
                        id={legendId}
                        title="Условные обозначения"
                        label="Легенда сигналов"
                        onClose={onToggleLegend}
                    >
                        <SpectrumLegend
                            rows={getLegendRows(rows, axisUnit)}
                            activeKey={activeKey}
                            listLabel="Кривые выбранных сигналов"
                            onSelectEntry={(key) => selectEntry(key, true)}
                        />
                    </SpectrumSidePanel>
                </div>
            )}
        </div>
    )
}
