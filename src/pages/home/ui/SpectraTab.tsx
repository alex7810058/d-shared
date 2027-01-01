import {useQueryClient} from '@tanstack/react-query'
import {ListX, Minus, Plus} from 'lucide-react'
import {
    useCallback,
    useId,
    useRef,
    useState,
    type Dispatch,
    type KeyboardEvent,
    type SetStateAction,
} from 'react'

import {
    MeasurementSelection,
    initialSpectraFilters,
    useAcousticDeletion,
    useSpectraData,
    useSpectraSelection,
    type SpectraEntry,
    SpectraList,
    describeAcousticPeriod,
    describeAcousticRecord,
    getSpectrumRotationFrequencyHz,
} from '@/features/measurement-selection'
import {queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {TabsContent} from '@/shared/ui/tabs'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import {
    useMeasurementPreferences,
    type MeasurementPreferencesState,
} from '../hooks/useMeasurementPreferences'
import {useSpectraViewSet} from '../hooks/useSpectraViewSet'
import {useSpectrumPeakParameters} from '../hooks/useSpectrumPeakParameters'
import {useSpectrumSpacing} from '../hooks/useSpectrumSpacing'
import {useSpectrumViewFocus} from '../hooks/useSpectrumViewFocus'
import {initialSpectrumDisplay, type SpectrumHarmonicsMode} from '../model/spectrum-display'
import {canDisplaySpectrumDecibels, type SpectrumUnits} from '../utils/spectrum-units'
import {isSignalVector, matchesSpectrumFunctionKey} from '../utils/utils'
import {InformativeFrequenciesDialog} from './spectra/InformativeFrequenciesDialog'
import {ScalarSetpointsDialog} from './spectra/ScalarSetpointsDialog'
import {SpectraSpacingDialog} from './spectra/SpectraSpacingDialog'
import {SpectraToolbar} from './spectra/SpectraToolbar'
import {SpectrumView} from './spectra/SpectrumView'

const modes = [
    {value: 'select', label: 'Выбор спектра для просмотра'},
    {value: 'view', label: 'Просмотр спектров'},
] as const

type SpectraTabProps = {
    uid: number
    unitId?: string
    name: string
    entries: SpectraEntry[]
    setEntries: Dispatch<SetStateAction<SpectraEntry[]>>
    preferencesState?: MeasurementPreferencesState
    initialView?: boolean
}

export function SpectraTab({
    uid,
    unitId,
    name,
    entries: allEntries,
    setEntries,
    preferencesState,
    initialView = false,
}: SpectraTabProps) {
    const queryClient = useQueryClient()
    const localPreferences = useMeasurementPreferences(String(uid))
    const [preferences, setPreferences] = preferencesState ?? localPreferences
    const source = unitId ? (preferences.preferredSource ?? 'savedMeasurements') : 'archive'
    const legendId = useId()
    const legendTrigger = useRef<HTMLButtonElement>(null)
    const peakAnalysisId = useId()
    const peakAnalysisTrigger = useRef<HTMLButtonElement>(null)
    const sectionId = useId()
    const sectionTrigger = useRef<HTMLButtonElement>(null)
    const {viewRef, rememberGraph, restoreChartFocus} = useSpectrumViewFocus()
    const spacingApplied = useRef(false)
    const [chartResetSlot, setChartResetSlot] = useState<HTMLSpanElement | null>(null)
    const [chartHelpSlot, setChartHelpSlot] = useState<HTMLSpanElement | null>(null)
    const [legendOpen, setLegendOpen] = useState(true)
    const [peakAnalysisRequested, setPeakAnalysisRequested] = useState(false)
    const [sectionRequested, setSectionRequested] = useState(false)
    const [spacingTrigger, setSpacingTrigger] = useState<HTMLElement | null>(null)
    const [display, setDisplay] = useState(initialSpectrumDisplay)
    const [requestedHarmonicsMode, setHarmonicsMode] = useState<SpectrumHarmonicsMode>('none')
    const [relativeFrequencyRequested, setRelativeFrequencyRequested] = useState(false)
    const [decibelsRequested, setDecibelsRequested] = useState(false)
    const [unitSelection, setUnitSelection] = useState<{signature: string; unit: SpectrumUnits}>()
    const [unitsAvailability, setUnitsAvailability] = useState<{
        signature: string
        available: boolean
    }>()
    const [mode, setMode] = useState<(typeof modes)[number]['value']>(
        initialView ? 'view' : 'select',
    )
    const [hasOpenedView, setHasOpenedView] = useState(initialView)
    const [frequencyDetails, setFrequencyDetails] = useState<{
        entry: SpectraEntry
        trigger: HTMLElement | null
    } | null>(null)
    const [scalarDetails, setScalarDetails] = useState<{
        record: SpectraEntry
        trigger: HTMLButtonElement
    } | null>(null)
    const data = useSpectraData(uid, name, source === 'savedMeasurements' ? unitId : undefined, [
        preferences.filtersBySource?.[source] ?? initialSpectraFilters,
        (action) =>
            setPreferences((current) => {
                const previous = current.filtersBySource?.[source] ?? initialSpectraFilters
                const filters = typeof action === 'function' ? action(previous) : action
                return {
                    ...current,
                    filtersBySource: {...current.filtersBySource, [source]: filters},
                }
            }),
    ])
    const deletion = useAcousticDeletion(
        uid,
        unitId,
        source,
        data.periodItems,
        data.measured,
        setEntries,
    )
    const measuredSelection = useSpectraSelection(data.measured.map((entry) => entry.key))
    const selected = data.measured.filter(({key}) => measuredSelection.keys.has(key))
    const viewSet = useSpectraViewSet(source, allEntries, setEntries, selected)
    const viewedEntry = viewSet.viewedEntry
    const hasSpectrum = viewedEntry?.acsType === 1 && viewedEntry.recordKind === 'vector'
    const peakParameters = useSpectrumPeakParameters(hasSpectrum ? viewedEntry : undefined)
    const peakAnalysisOpen = Boolean(hasSpectrum && peakAnalysisRequested)
    const hasSignalOverview =
        viewedEntry &&
        isSignalVector(viewedEntry) &&
        viewSet.entries.filter(isSignalVector).length > 1
    const hasLegend = Boolean(hasSpectrum || hasSignalOverview)
    const hasAcousticGraph =
        viewedEntry?.recordKind === 'vector' &&
        (viewedEntry.acsType === 1 || viewedEntry.acsType === 2)
    const {spacing, setSpacing, spacingShortcut} = useSpectrumSpacing(
        mode === 'view' && Boolean(hasAcousticGraph),
    )
    const frequencyEntry =
        mode === 'view' && hasSpectrum && viewedEntry.source === 'savedMeasurements'
            ? viewedEntry
            : undefined
    const canUseHarmonics = Boolean(hasSpectrum)
    const canUseRotationHarmonics =
        canUseHarmonics &&
        viewedEntry !== undefined &&
        getSpectrumRotationFrequencyHz(viewedEntry) !== undefined
    const harmonicsMode =
        canUseHarmonics && (requestedHarmonicsMode !== 'rotation' || canUseRotationHarmonics)
            ? requestedHarmonicsMode
            : 'none'
    const canUseDecibels =
        viewSet.entries.length > 0 &&
        viewSet.entries.every((entry) => canDisplaySpectrumDecibels(entry))
    const decibels = decibelsRequested && canUseDecibels
    const canUseRelativeFrequency =
        hasSpectrum &&
        viewSet.entries.length > 0 &&
        viewSet.entries.every((entry) => getSpectrumRotationFrequencyHz(entry) !== undefined)
    const relativeFrequency = Boolean(relativeFrequencyRequested && canUseRelativeFrequency)
    const canOpenSection = Boolean(hasSpectrum && !relativeFrequency)
    const sectionOpen = canOpenSection && sectionRequested
    const signature = viewedEntry
        ? [
              viewedEntry.source,
              viewedEntry.acsType,
              viewedEntry.acsMode,
              viewedEntry.scale,
              viewedEntry.units,
          ].join(':')
        : ''
    const originalUnit =
        viewedEntry?.units === 1 || viewedEntry?.units === 2 || viewedEntry?.units === 4
            ? viewedEntry.units
            : undefined
    const selectedUnit = unitSelection?.signature === signature ? unitSelection.unit : originalUnit
    const canConvertUnits =
        hasSpectrum && unitsAvailability?.signature === signature && unitsAvailability.available
    const canChangeUnits = canConvertUnits && !decibels

    const updateUnitsAvailability = useCallback(
        (available: boolean) => {
            setUnitsAvailability((current) =>
                current?.signature === signature && current.available === available
                    ? current
                    : {signature, available},
            )
        },
        [signature],
    )

    function toggleLegend() {
        setLegendOpen((open) => !open)
        if (!restoreChartFocus()) legendTrigger.current?.focus()
    }

    function closeSection() {
        setSectionRequested(false)
        if (!restoreChartFocus()) sectionTrigger.current?.focus()
    }

    function closePeakAnalysis() {
        setPeakAnalysisRequested(false)
        if (!restoreChartFocus()) peakAnalysisTrigger.current?.focus()
    }

    function changeUnit(unit: SpectrumUnits) {
        if (canChangeUnits) setUnitSelection({signature, unit})
    }

    function cycleUnit() {
        if (!canChangeUnits || selectedUnit === undefined) return
        changeUnit(selectedUnit === 1 ? 2 : selectedUnit === 2 ? 4 : 1)
    }

    function openFrequencyDetails(trigger: HTMLElement | null) {
        if (frequencyEntry) setFrequencyDetails({entry: frequencyEntry, trigger})
    }

    function handleViewKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        if (mode !== 'view' || event.defaultPrevented) return
        if (frequencyDetails) {
            if (matchesSpectrumFunctionKey(event, 'F5')) event.preventDefault()
            return
        }
        const target = event.target
        if (
            target instanceof HTMLElement &&
            (target.isContentEditable || target.matches('input, textarea'))
        )
            return
        if (frequencyEntry && matchesSpectrumFunctionKey(event, 'F5')) {
            event.preventDefault()
            const focused = event.currentTarget.ownerDocument.activeElement
            if (!event.repeat) openFrequencyDetails(focused instanceof HTMLElement ? focused : null)
            return
        }
        if (
            canUseHarmonics &&
            event.key === 'F2' &&
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey
        ) {
            event.preventDefault()
            const modes: SpectrumHarmonicsMode[] = ['none', 'marker', 'rotation', 'bearing']
            let index = modes.indexOf(harmonicsMode)
            do index = (index + 1) % modes.length
            while (modes[index] === 'rotation' && !canUseRotationHarmonics)
            setHarmonicsMode(modes[index] ?? 'none')
            return
        }
        if (
            canUseHarmonics &&
            event.altKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey
        ) {
            const key = event.code || `Key${event.key.toUpperCase()}`
            const next =
                key === 'KeyJ'
                    ? 'rotation'
                    : key === 'KeyV'
                      ? 'marker'
                      : key === 'KeyY'
                        ? 'none'
                        : undefined
            if (next && (next !== 'rotation' || canUseRotationHarmonics)) {
                event.preventDefault()
                setHarmonicsMode(next)
                return
            }
        }
        if (canUseRelativeFrequency && matchesSpectrumFunctionKey(event, 'F7')) {
            event.preventDefault()
            setRelativeFrequencyRequested((current) => !current)
            return
        }
        if (!canChangeUnits || !matchesSpectrumFunctionKey(event, 'F3')) return
        event.preventDefault()
        cycleUnit()
    }

    function changeSource(value: string) {
        if (value !== 'archive' && value !== 'savedMeasurements') return
        measuredSelection.reset()
        viewSet.selection.reset()
        setPreferences((current) => ({...current, preferredSource: value}))
    }

    function activateMeasured(key: string, trigger: HTMLButtonElement) {
        const entry = data.measured.find((entry) => entry.key === key)
        if (!entry) return
        if (entry.recordKind === 'scalar') setScalarDetails({record: entry, trigger})
        else viewSet.addEntries([entry])
    }

    function refreshMissingRecord(entry: SpectraEntry) {
        const {ts, objectIdKnown, objectId} = entry.period
        const id = entry.period.source === 'savedMeasurements' ? entry.period.unitId : entry.uid
        viewSet.removeEntry(entry.key)
        setMode('select')
        void queryClient.invalidateQueries({
            queryKey: queryKeys.home.acousticRecords(id, ts, objectIdKnown, objectId),
        })
    }

    return (
        <SegmentedControl
            aria-label="Режим работы со спектрами"
            value={mode}
            onValueChange={(next) => {
                if (next === 'view') setHasOpenedView(true)
                setMode(next)
            }}
            onKeyDown={handleViewKeyDown}
            options={modes}
            className={`min-h-0 font-[family-name:'Segoe_UI',var(--type-ui)] ${
                mode === 'view' ? '-m-4 gap-2 bg-white p-4 sm:flex-1' : 'gap-3 sm:h-full'
            }`}
            listClassName="shrink-0 flex-wrap justify-start group-data-[orientation=horizontal]/tabs:h-auto"
        >
            <TabsContent value="select" className="min-h-0">
                <MeasurementSelection
                    name={name}
                    unitId={unitId}
                    source={source}
                    onSourceChange={changeSource}
                    data={data}
                    deletion={deletion}
                    selection={measuredSelection}
                    onActivate={activateMeasured}
                >
                    <TooltipProvider>
                        <div className="mt-3 flex min-h-0 flex-[0.55] flex-col gap-3">
                            <div className="flex shrink-0 flex-wrap items-start justify-between gap-2">
                                <h4 className="text-xl leading-[27px] font-semibold">
                                    Выбранные акустические данные
                                </h4>
                                <fieldset
                                    aria-label="Действия с набором просмотра"
                                    className="flex gap-2"
                                >
                                    <SelectionButton
                                        label="Добавить выбранные записи"
                                        disabled={!viewSet.canAdd}
                                        onClick={viewSet.addSelected}
                                    >
                                        <Plus className="size-6" />
                                    </SelectionButton>
                                    <SelectionButton
                                        label="Убрать выбранные записи из просмотра"
                                        disabled={!viewSet.selection.keys.size}
                                        onClick={viewSet.removeSelected}
                                    >
                                        <Minus className="size-6" />
                                    </SelectionButton>
                                    <SelectionButton
                                        label="Убрать всё из просмотра"
                                        disabled={viewSet.entries.length === 0}
                                        onClick={viewSet.removeAll}
                                    >
                                        <ListX className="size-6" />
                                    </SelectionButton>
                                </fieldset>
                            </div>
                            <SpectraList
                                name="Выбранные акустические данные"
                                rows={viewSet.entries.map((entry) => ({
                                    key: entry.key,
                                    label: describeAcousticRecord(entry),
                                    detail: `${entry.aggregateName} · ${describeAcousticPeriod(entry.period)}`,
                                    action: (
                                        <SelectionButton
                                            label="Убрать запись из просмотра"
                                            onClick={() => viewSet.removeEntry(entry.key)}
                                        >
                                            <Minus className="size-6" />
                                        </SelectionButton>
                                    ),
                                }))}
                                selection={viewSet.selection}
                                showCheckbox={false}
                                className="bg-gray-5 min-h-0 flex-1 rounded-lg p-4 max-sm:max-h-52"
                            />
                        </div>
                    </TooltipProvider>
                </MeasurementSelection>
            </TabsContent>
            <TabsContent
                ref={viewRef}
                value="view"
                onFocusCapture={rememberGraph}
                forceMount
                hidden={mode !== 'view'}
                className="@container min-h-0 flex-col overflow-y-auto px-1 data-[state=active]:flex"
            >
                <SpectraToolbar
                    display={display}
                    onOpenSpacing={hasAcousticGraph ? setSpacingTrigger : undefined}
                    onDisplayChange={setDisplay}
                    onRestoreChartFocus={restoreChartFocus}
                    legendId={hasLegend ? legendId : undefined}
                    legendOpen={hasLegend && legendOpen}
                    legendTrigger={legendTrigger}
                    chartHelpSlot={hasAcousticGraph ? setChartHelpSlot : undefined}
                    chartResetSlot={hasAcousticGraph ? setChartResetSlot : undefined}
                    onToggleLegend={toggleLegend}
                    peakAnalysisTrigger={peakAnalysisTrigger}
                    peakAnalysisId={hasSpectrum ? peakAnalysisId : undefined}
                    peakAnalysisOpen={peakAnalysisOpen}
                    onTogglePeakAnalysis={() => setPeakAnalysisRequested((open) => !open)}
                    sectionTrigger={sectionTrigger}
                    sectionId={canOpenSection ? sectionId : undefined}
                    sectionOpen={sectionOpen}
                    onToggleSection={() => setSectionRequested((open) => !open)}
                    selectedUnit={selectedUnit}
                    canChangeUnits={canChangeUnits}
                    onUnitChange={changeUnit}
                    decibels={decibels}
                    canUseDecibels={canUseDecibels}
                    onDecibelsChange={setDecibelsRequested}
                    relativeFrequency={relativeFrequency}
                    canUseRelativeFrequency={Boolean(canUseRelativeFrequency)}
                    onRelativeFrequencyChange={setRelativeFrequencyRequested}
                    harmonicsMode={harmonicsMode}
                    canUseHarmonics={canUseHarmonics}
                    canUseRotationHarmonics={canUseRotationHarmonics}
                    onHarmonicsModeChange={setHarmonicsMode}
                    onOpenInformativeFrequencies={frequencyEntry ? openFrequencyDetails : undefined}
                />
                {hasOpenedView && (
                    <SpectrumView
                        chartHelpSlot={chartHelpSlot}
                        chartResetSlot={chartResetSlot}
                        visible={mode === 'view'}
                        display={display}
                        spacing={spacing}
                        spacingShortcut={spacingShortcut}
                        entry={viewedEntry}
                        entries={viewSet.entries}
                        onSelectEntry={viewSet.selectViewedEntry}
                        onRestoreChartFocus={restoreChartFocus}
                        onRecordMissing={refreshMissingRecord}
                        legendId={legendId}
                        legendOpen={legendOpen}
                        onToggleLegend={toggleLegend}
                        peakAnalysis={
                            peakAnalysisOpen
                                ? {
                                      id: peakAnalysisId,
                                      onClose: closePeakAnalysis,
                                      parameters: peakParameters,
                                  }
                                : undefined
                        }
                        section={sectionOpen ? {id: sectionId, onClose: closeSection} : undefined}
                        selectedUnit={canConvertUnits ? selectedUnit : undefined}
                        onUnitsAvailabilityChange={updateUnitsAvailability}
                        onCycleUnits={canChangeUnits ? cycleUnit : undefined}
                        decibels={decibels}
                        relativeFrequency={relativeFrequency}
                        relativeAvailable={Boolean(canUseRelativeFrequency)}
                        harmonicsMode={harmonicsMode}
                    />
                )}
            </TabsContent>
            {spacingTrigger && (
                <SpectraSpacingDialog
                    value={spacing}
                    onApply={(value) => {
                        setSpacing(value)
                        spacingApplied.current = true
                    }}
                    onClose={() => setSpacingTrigger(null)}
                    onCloseAutoFocus={(event) => {
                        const applied = spacingApplied.current
                        spacingApplied.current = false
                        if (applied && restoreChartFocus()) {
                            event.preventDefault()
                            return
                        }
                        if (!spacingTrigger.isConnected) return
                        event.preventDefault()
                        spacingTrigger.focus()
                    }}
                />
            )}
            {frequencyDetails && (
                <InformativeFrequenciesDialog
                    entry={frequencyDetails.entry}
                    onOpenChange={(open) => {
                        if (!open) setFrequencyDetails(null)
                    }}
                    onCloseAutoFocus={(event) => {
                        if (!frequencyDetails.trigger?.isConnected) return
                        event.preventDefault()
                        frequencyDetails.trigger.focus()
                    }}
                />
            )}
            {scalarDetails && (
                <ScalarSetpointsDialog
                    record={scalarDetails.record}
                    trigger={scalarDetails.trigger}
                    onClose={() => setScalarDetails(null)}
                />
            )}
        </SegmentedControl>
    )
}

function SelectionButton({
    label,
    disabled,
    onClick,
    children,
}: {
    label: string
    disabled?: boolean
    onClick: () => void
    children: React.ReactNode
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span className="inline-flex">
                    <Button
                        type="button"
                        aria-label={label}
                        size="icon-xs"
                        variant="ghost"
                        className="text-icon"
                        disabled={disabled}
                        onClick={onClick}
                    >
                        {children}
                    </Button>
                </span>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    )
}
