import {useMemo, type KeyboardEvent} from 'react'
import {ZodError} from 'zod'

import {
    type SpectraEntry,
    describeAcousticPeriod,
    describeAcousticRecord,
    spectrumAmplitudeUnit,
} from '@/features/measurement-selection'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'

import {SpectrumAxisUnavailable, SpectrumDataInvalid} from '../../api/spectrum-series-repository'
import type {SpectrumMarkers} from '../../hooks/useSpectrumMarkers'
import type {SpectrumScales} from '../../hooks/useSpectrumScales'
import {useSpectrumSeries} from '../../hooks/useSpectrumSeries'
import type {SignalGroupShortcuts} from '../../model/spectra'
import {initialSpectrumSpacing, type SpectrumHarmonicLine} from '../../model/spectrum-display'
import type {
    SpectrumDisplay,
    SpectrumFill,
    SpectrumHarmonicsMode,
} from '../../model/spectrum-display'
import {getDisplayedSpectrumSeries, type SpectrumUnits} from '../../utils/spectrum-units'
import {SignalOverview} from './SignalOverview'
import {chartAxes, SpectrumChart} from './SpectrumChart'
import {SpectrumHeading} from './SpectrumHeading'
import {SpectrumOverview} from './SpectrumOverview'
import type {SpectrumPeakAnalysisControl} from './SpectrumPeakAnalysis'

export function SpectrumView({
    visible = true,
    chartHelpSlot,
    chartResetSlot,
    display,
    spacing = initialSpectrumSpacing,
    spacingShortcut,
    entry,
    entries,
    onSelectEntry,
    onRestoreChartFocus,
    onToggleLegend,
    onRecordMissing,
    legendId,
    legendOpen,
    peakAnalysis,
    section,
    selectedUnit,
    onUnitsAvailabilityChange,
    onCycleUnits,
    relativeFrequency = false,
    relativeAvailable = false,
    decibels = false,
    harmonicsMode = 'none',
}: {
    visible?: boolean
    chartHelpSlot?: HTMLSpanElement | null
    chartResetSlot?: HTMLSpanElement | null
    display: SpectrumDisplay
    spacing?: number
    spacingShortcut?: (event: KeyboardEvent<HTMLDivElement>) => void
    entry: SpectraEntry | undefined
    entries: SpectraEntry[]
    onSelectEntry: (key: string) => void
    onRestoreChartFocus?: () => void
    onToggleLegend: () => void
    onRecordMissing: (entry: SpectraEntry) => void
    legendId: string
    legendOpen: boolean
    peakAnalysis?: SpectrumPeakAnalysisControl
    section?: {id: string; onClose: () => void}
    selectedUnit?: SpectrumUnits
    onUnitsAvailabilityChange: (available: boolean) => void
    onCycleUnits?: () => void
    relativeFrequency?: boolean
    relativeAvailable?: boolean
    decibels?: boolean
    harmonicsMode?: SpectrumHarmonicsMode
}) {
    if (!entry)
        return <DataState className="mt-3" title="Добавьте спектр или сигнал в набор просмотра" />
    if ((entry.acsType !== 1 && entry.acsType !== 2) || entry.recordKind !== 'vector') {
        return <DataState className="mt-3" title="Для графика выберите спектр или сигнал" />
    }
    if (entry.acsType === 2) {
        return (
            <SignalOverview
                helpSlot={chartHelpSlot}
                resetSlot={chartResetSlot}
                onRestoreChartFocus={onRestoreChartFocus}
                visible={visible}
                entries={entries}
                activeEntry={entry}
                onSelectEntry={onSelectEntry}
                onToggleLegend={onToggleLegend}
                legendId={legendId}
                legendOpen={legendOpen}
                renderActive={(markers, color, scales, hasOverview, cycleMs, groupShortcuts) => (
                    <LoadedSpectrum
                        entry={entry}
                        color={color}
                        cycleMs={cycleMs}
                        signalGroupShortcuts={groupShortcuts}
                        onRecordMissing={() => onRecordMissing(entry)}
                        linkedMarkers={markers}
                        scales={scales}
                        fillPanel={hasOverview}
                    />
                )}
            />
        )
    }
    return (
        <SpectrumOverview
            helpSlot={chartHelpSlot}
            resetSlot={chartResetSlot}
            visible={visible}
            display={display}
            spacing={spacing}
            spacingShortcut={spacingShortcut}
            harmonicsMode={harmonicsMode}
            entries={entries}
            activeKey={entry.key}
            onSelectEntry={onSelectEntry}
            onRestoreChartFocus={onRestoreChartFocus}
            onToggleLegend={onToggleLegend}
            legendId={legendId}
            legendOpen={legendOpen}
            peakAnalysis={peakAnalysis}
            section={section}
            selectedUnit={selectedUnit}
            onUnitsAvailabilityChange={onUnitsAvailabilityChange}
            onCycleUnits={onCycleUnits}
            relativeFrequency={relativeFrequency}
            relativeAvailable={relativeAvailable}
            decibels={decibels}
            renderActiveSpectrum={(
                markers,
                scales,
                displayUnit,
                onSpacingKeyDown,
                harmonics,
                relativeToHz,
                harmonicsStatus,
                color,
            ) => (
                <LoadedSpectrum
                    fill={display.fill}
                    color={color}
                    harmonics={harmonics}
                    relativeToHz={relativeToHz}
                    harmonicsStatus={harmonicsStatus}
                    onSpacingKeyDown={onSpacingKeyDown}
                    entry={entry}
                    onRecordMissing={() => onRecordMissing(entry)}
                    linkedMarkers={markers}
                    scales={scales}
                    selectedUnit={displayUnit}
                    unitsShortcut={Boolean(onCycleUnits)}
                    relativeFrequency={relativeFrequency}
                    relativeAvailable={relativeAvailable}
                    decibels={decibels}
                />
            )}
        />
    )
}

function LoadedSpectrum({
    fill,
    color,
    onSpacingKeyDown,
    entry,
    onRecordMissing,
    linkedMarkers,
    scales,
    fillPanel = linkedMarkers !== undefined,
    selectedUnit,
    unitsShortcut,
    relativeFrequency = false,
    relativeAvailable,
    decibels = false,
    harmonics,
    relativeToHz,
    harmonicsStatus,
    cycleMs,
    signalGroupShortcuts,
}: {
    fill?: SpectrumFill
    color?: string
    onSpacingKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void
    entry: SpectraEntry
    onRecordMissing: () => void
    linkedMarkers?: SpectrumMarkers
    scales?: SpectrumScales
    fillPanel?: boolean
    selectedUnit?: SpectrumUnits
    unitsShortcut?: boolean
    relativeFrequency?: boolean
    relativeAvailable?: boolean
    decibels?: boolean
    harmonics?: SpectrumHarmonicLine[]
    relativeToHz?: number
    cycleMs?: number
    signalGroupShortcuts?: SignalGroupShortcuts
    harmonicsStatus?: string
}) {
    const hasOverview = linkedMarkers !== undefined
    const query = useSpectrumSeries(entry, hasOverview)
    const converted = useMemo(
        () =>
            query.data &&
            getDisplayedSpectrumSeries(
                query.data,
                entry,
                selectedUnit,
                relativeFrequency,
                decibels,
            ),
        [query.data, entry, selectedUnit, relativeFrequency, decibels],
    )
    const isSignal = entry.acsType === 2
    const recordName = isSignal ? 'сигнала' : 'спектра'
    if (query.isPending) {
        return <DataState className="mt-3" tone="loading" title={`Загрузка ${recordName}…`} />
    }
    if (query.isLoadingError) {
        if (query.error instanceof SpectrumAxisUnavailable) {
            return (
                <DataState className="mt-3" title="Частотная ось недоступна">
                    {query.error.reason}
                </DataState>
            )
        }
        const missing = query.error.message === 'ACOUSTIC_RECORD_NOT_FOUND'
        const invalid =
            query.error instanceof SpectrumDataInvalid || query.error instanceof ZodError
        const title = missing
            ? `Запись ${recordName} отсутствует`
            : invalid
              ? `Данные ${recordName} не прошли проверку`
              : isSignal
                ? 'Не удалось загрузить сигнал'
                : 'Не удалось загрузить спектр'
        return (
            <DataState
                className="mt-3"
                tone="error"
                title={title}
                action={
                    <Button
                        size="xs"
                        variant="outline"
                        onClick={missing ? onRecordMissing : () => void query.refetch()}
                    >
                        {missing ? 'Обновить список' : 'Повторить'}
                    </Button>
                }
            />
        )
    }
    const series = converted
    if (!series) {
        return <DataState className="mt-3" title="В архиве нет параметров частотной оси" />
    }
    if (!series.amplitudes.some(Number.isFinite)) {
        return <DataState className="mt-3" title="В записи нет отсчётов для графика" />
    }

    const context = entry.aggregateContext
    const unitId =
        context?.unitId ??
        (entry.period.source === 'savedMeasurements' ? entry.period.unitId : undefined)
    const aggregateName =
        context?.name ?? (entry.source === 'archive' ? entry.aggregateName : undefined)
    const aggregate = [unitId, aggregateName].filter(Boolean).join(' — ')
    const title = [
        aggregate,
        context?.placementName,
        describeAcousticPeriod(entry.period),
        describeAcousticRecord(entry),
    ]
        .filter(Boolean)
        .join(' · ')
    const units = series !== query.data ? (selectedUnit ?? entry.units) : entry.units
    const unit = spectrumAmplitudeUnit({
        ...entry,
        units,
        scale: decibels ? 1 : entry.scale,
    })
    const amplitudeLabel = unit ? `Амплитуда, ${unit}` : 'Амплитуда'
    const axis = relativeFrequency ? {label: 'Частота, F₀'} : chartAxes[series.axisUnit]
    const chartKey = isSignal
        ? entry.key
        : [entry.key, series.axisUnit, series.origin, series.step, series.amplitudes.length].join(
              ':',
          )
    return (
        <figure
            aria-label={`График ${recordName}. ${title}. ${axis.label}. ${amplitudeLabel}`}
            className={`border-gray-10 min-w-0 rounded border p-2 sm:p-3 ${fillPanel ? 'flex h-full min-h-0 flex-col overflow-auto' : 'mt-3'}`}
        >
            <SpectrumHeading entry={entry} />
            {harmonicsStatus && (
                <output className="text-ink-muted px-1 text-sm">{harmonicsStatus}</output>
            )}
            <SpectrumChart
                fill={fill}
                color={color}
                harmonics={harmonics}
                relativeToHz={relativeToHz}
                onSpacingKeyDown={onSpacingKeyDown}
                key={chartKey}
                series={series}
                statistics={{
                    source: query.data ?? series,
                    units,
                    upperFrequency: entry.upperFreq,
                    cycleMs,
                }}
                recordName={recordName}
                amplitudeLabel={amplitudeLabel}
                unit={unit}
                isSignal={isSignal}
                signalGroupShortcuts={signalGroupShortcuts}
                fillPanel={fillPanel}
                linkedMarkers={linkedMarkers}
                scales={scales}
                unitsShortcut={unitsShortcut}
                relativeFrequency={relativeFrequency}
                relativeAvailable={relativeAvailable}
            />
        </figure>
    )
}
