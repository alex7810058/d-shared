import {useMemo, type KeyboardEvent, type ReactNode} from 'react'
import {createPortal} from 'react-dom'

import {
    type SpectraEntry,
    describeAcousticPeriod,
    describeAcousticRecord,
    getSpectrumRotationFrequencyHz,
    spectrumAmplitudeUnit,
} from '@/features/measurement-selection'
import {cn} from '@/shared/lib/utils'
import {ResizableHandle, ResizablePanel, ResizablePanelGroup} from '@/shared/ui/resizable'

import {SpectrumAxisUnavailable} from '../../api/spectrum-series-repository'
import {useSpectrumColors} from '../../hooks/useSpectrumColors'
import {useSpectrumHarmonics} from '../../hooks/useSpectrumHarmonics'
import {useSpectrumMarkers, type SpectrumMarkers} from '../../hooks/useSpectrumMarkers'
import {useSpectrumRelativeScale} from '../../hooks/useSpectrumRelativeScale'
import {useSpectrumScales, type SpectrumScales} from '../../hooks/useSpectrumScales'
import {useSpectrumSelectionShortcuts} from '../../hooks/useSpectrumSelectionShortcuts'
import {useSpectrumOverviewSeries} from '../../hooks/useSpectrumSeries'
import {useSpectrumUnitsAvailability} from '../../hooks/useSpectrumUnitsAvailability'
import type {SpectrumHarmonicLine} from '../../model/spectrum-display'
import type {SpectrumDisplay, SpectrumHarmonicsMode} from '../../model/spectrum-display'
import {getDisplayedSpectrumSeries, type SpectrumUnits} from '../../utils/spectrum-units'
import {getSpectrumPoints} from '../../utils/utils'
import {AcousticChartHelp} from './AcousticChartHelp'
import {AcousticChartReset} from './AcousticChartReset'
import {SpectrumLegend} from './SpectrumLegend'
import {SpectrumOverviewPlot} from './SpectrumOverviewPlot'
import {SpectrumPeakAnalysis, type SpectrumPeakAnalysisControl} from './SpectrumPeakAnalysis'
import {SpectrumSectionChart} from './SpectrumSectionChart'
import {SpectrumSidePanel} from './SpectrumSidePanel'

function getRows(
    entries: SpectraEntry[],
    queries: ReturnType<typeof useSpectrumOverviewSeries>,
    selectedUnit: SpectrumUnits | undefined,
    relativeFrequency: boolean,
    decibels: boolean,
    spectrumColors: string[],
) {
    return entries.map((entry, index) => {
        const {data: original, error, isPending = true} = queries[index] ?? {}
        const data =
            original &&
            getDisplayedSpectrumSeries(original, entry, selectedUnit, relativeFrequency, decibels)
        const color = spectrumColors[index % spectrumColors.length] ?? ''
        const label = `${entry.aggregateName} · ${describeAcousticPeriod(entry.period)} · ${describeAcousticRecord(entry)}`
        if (data?.axisUnit === 'Hz' && data.amplitudes.some(Number.isFinite)) {
            return {
                key: entry.key,
                color,
                label,
                entry,
                curve: {
                    key: entry.key,
                    color,
                    label,
                    pointNo: entry.pointNo,
                    step: data.step,
                    data: getSpectrumPoints(data),
                },
            }
        }

        let status: string
        if (isPending) status = 'Загрузка…'
        else if (error instanceof SpectrumAxisUnavailable)
            status = `Частотная ось недоступна. ${error.reason}`
        else if (error?.message === 'ACOUSTIC_RECORD_NOT_FOUND')
            status = 'Запись спектра отсутствует'
        else if (error) status = 'Не удалось загрузить спектр'
        else if (data?.axisUnit === 'Hz') status = 'В записи нет отсчётов для графика'
        else status = 'Частотная ось недоступна'

        return {key: entry.key, color, label, status, entry}
    })
}

/** Отображает активный спектр, общий график и боковые панели. */
export function SpectrumOverview({
    visible,
    helpSlot,
    resetSlot,
    display,
    harmonicsMode,
    entries,
    activeKey,
    onSelectEntry,
    onRestoreChartFocus,
    onToggleLegend,
    legendId,
    legendOpen,
    peakAnalysis,
    section,
    renderActiveSpectrum,
    spacing,
    spacingShortcut,
    selectedUnit,
    onUnitsAvailabilityChange,
    onCycleUnits,
    relativeFrequency = false,
    relativeAvailable = false,
    decibels = false,
}: {
    visible: boolean
    helpSlot?: HTMLSpanElement | null
    resetSlot?: HTMLSpanElement | null
    display: SpectrumDisplay
    harmonicsMode: SpectrumHarmonicsMode
    entries: SpectraEntry[]
    activeKey: string
    onSelectEntry: (key: string) => void
    onRestoreChartFocus?: () => void
    onToggleLegend: () => void
    legendId: string
    legendOpen: boolean
    peakAnalysis?: SpectrumPeakAnalysisControl
    section?: {id: string; onClose: () => void}
    renderActiveSpectrum: (
        markers: SpectrumMarkers,
        scales: SpectrumScales,
        displayUnit: SpectrumUnits | undefined,
        onSpacingKeyDown: ((event: KeyboardEvent<HTMLDivElement>) => void) | undefined,
        harmonics: SpectrumHarmonicLine[],
        relativeToHz: number | undefined,
        harmonicsStatus: string | undefined,
        color: string | undefined,
    ) => ReactNode
    spacing: number
    spacingShortcut?: (event: KeyboardEvent<HTMLDivElement>) => void
    selectedUnit?: SpectrumUnits
    onUnitsAvailabilityChange: (available: boolean) => void
    onCycleUnits?: () => void
    relativeFrequency?: boolean
    relativeAvailable?: boolean
    decibels?: boolean
}) {
    const queries = useSpectrumOverviewSeries(entries)
    const spectrumColors = useSpectrumColors()
    const unitsAvailable = useSpectrumUnitsAvailability(entries, queries, onUnitsAvailabilityChange)
    const displayUnit = unitsAvailable ? selectedUnit : undefined
    const rows = useMemo(
        () => getRows(entries, queries, displayUnit, relativeFrequency, decibels, spectrumColors),
        [entries, queries, displayUnit, relativeFrequency, decibels, spectrumColors],
    )
    const curves = useMemo(() => rows.flatMap(({curve}) => (curve ? [curve] : [])), [rows])
    const unit =
        entries[0] &&
        spectrumAmplitudeUnit({
            ...entries[0],
            units: displayUnit ?? entries[0].units,
            scale: decibels ? 1 : entries[0].scale,
        })
    const showSidePanels = legendOpen || Boolean(section || peakAnalysis)
    const amplitudeLabel = unit ? `Амплитуда, ${unit}` : 'Амплитуда'
    const activeIndex = entries.findIndex(({key}) => key === activeKey)
    const firstFrequency = rows[activeIndex]?.curve?.data[0]?.[0]
    const markers = useSpectrumMarkers(
        firstFrequency ?? (queries[activeIndex]?.isPending ? undefined : curves[0]?.data[0]?.[0]),
    )
    const scales = useSpectrumScales()
    const firstCoordinate = curves[0]?.data[0]?.[0]
    const canResetScale = curves.some(
        ({data}) => data.length > 1 || data[0]?.[0] !== firstCoordinate,
    )
    const {container, handleKeyDown, selectEntry, orderedCurves} = useSpectrumSelectionShortcuts(
        curves,
        entries,
        activeKey,
        onSelectEntry,
        onToggleLegend,
    )

    const activeEntry = entries[activeIndex]
    const harmonics = useSpectrumHarmonics(
        harmonicsMode,
        activeEntry,
        markers.active,
        relativeFrequency,
    )
    const relativeToHz =
        relativeFrequency && activeEntry ? getSpectrumRotationFrequencyHz(activeEntry) : undefined
    const rememberRelativeShortcutFocus = useSpectrumRelativeScale(
        relativeFrequency,
        activeEntry && getSpectrumRotationFrequencyHz(activeEntry),
        markers,
        scales,
        container,
    )

    return (
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Клавиши действуют при фокусе графиков внутри группы.
        <div
            ref={container}
            onKeyDown={(event) => {
                handleKeyDown(event)
                if (relativeAvailable) rememberRelativeShortcutFocus(event)
            }}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Группа объединяет графики и легенду.
            role="group"
            aria-label="Просмотр выбранных спектров"
            className={cn(
                'mt-3 grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] @min-[64rem]:grid-rows-[1fr]',
                showSidePanels && 'gap-3 @min-[64rem]:grid-cols-[minmax(0,1fr)_16.25rem]',
            )}
        >
            {resetSlot && canResetScale && (
                <AcousticChartReset
                    slot={resetSlot}
                    markers={markers}
                    scales={scales}
                    onRestoreFocus={onRestoreChartFocus}
                />
            )}
            {helpSlot &&
                curves.length > 0 &&
                createPortal(
                    <AcousticChartHelp
                        spectrum
                        canZoom={curves.some(({data}) => data.length > 1)}
                        group={{
                            switchChart: Boolean(rows[activeIndex]?.curve),
                            selectCurve: curves.length > 1,
                        }}
                    />,
                    helpSlot,
                )}
            <div className="min-h-[27rem] min-w-0 max-sm:min-h-[42rem]">
                <ResizablePanelGroup orientation="vertical" disabled={!visible}>
                    <ResizablePanel
                        defaultSize="46.6667vh"
                        groupResizeBehavior="preserve-pixel-size"
                        minSize="14rem"
                    >
                        {renderActiveSpectrum(
                            markers,
                            scales,
                            displayUnit,
                            spacingShortcut,
                            harmonics.lines,
                            relativeToHz,
                            harmonics.status,
                            rows[activeIndex]?.color,
                        )}
                    </ResizablePanel>
                    <ResizableHandle withHandle aria-label="Размер графиков" className="my-1" />
                    <ResizablePanel minSize="12rem">
                        <figure
                            aria-label="График выбранных спектров"
                            className="border-gray-10 flex h-full min-h-0 min-w-0 flex-col gap-1 overflow-auto rounded border p-2"
                        >
                            <figcaption className="px-1 text-sm">Выбранные спектры</figcaption>
                            {curves.length > 0 && (
                                <SpectrumOverviewPlot
                                    display={{...display, spacing, activeKey}}
                                    harmonics={harmonics.lines}
                                    relativeToHz={relativeToHz}
                                    onSpacingKeyDown={spacingShortcut}
                                    unitsShortcut={Boolean(onCycleUnits)}
                                    relativeFrequency={relativeFrequency}
                                    relativeAvailable={relativeAvailable}
                                    curves={orderedCurves}
                                    amplitudeLabel={amplitudeLabel}
                                    markers={markers}
                                    scales={scales}
                                />
                            )}
                        </figure>
                    </ResizablePanel>
                </ResizablePanelGroup>
            </div>
            <div hidden={!showSidePanels} className="min-w-0 space-y-3">
                <div hidden={!legendOpen}>
                    <SpectrumSidePanel
                        id={legendId}
                        title="Условные обозначения"
                        label="Легенда спектров"
                        onClose={onToggleLegend}
                    >
                        <SpectrumLegend
                            rows={rows}
                            activeKey={activeKey}
                            onSelectEntry={(key) => {
                                selectEntry(key)
                                onRestoreChartFocus?.()
                            }}
                        />
                    </SpectrumSidePanel>
                </div>
                {visible && peakAnalysis && activeEntry && (
                    <SpectrumPeakAnalysis
                        key={peakAnalysis.parameters.key}
                        control={peakAnalysis}
                        entry={activeEntry}
                        series={queries[activeIndex]?.data}
                        seriesPending={Boolean(queries[activeIndex]?.isPending)}
                        leftMarkerHz={markers.left * (relativeToHz ?? 1)}
                        rightMarkerHz={
                            markers.showRight ? markers.right * (relativeToHz ?? 1) : undefined
                        }
                        activeMarkerSide={markers.selectingRight ? 'right' : 'left'}
                    />
                )}
                {section && (
                    <SpectrumSidePanel
                        id={section.id}
                        title="Сечение спектров"
                        onClose={section.onClose}
                    >
                        <SpectrumSectionChart
                            frequency={orderedCurves.length ? markers.active : undefined}
                            curves={orderedCurves}
                            amplitudeLabel={amplitudeLabel}
                        />
                    </SpectrumSidePanel>
                )}
            </div>
        </div>
    )
}
