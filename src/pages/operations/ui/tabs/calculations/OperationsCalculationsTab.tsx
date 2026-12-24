import {useEffect, useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import type {SpectraEntry} from '@/features/measurement-selection'
import {TabsContent} from '@/shared/ui/tabs'

import {decodeFloatPayload} from '../../../api/acoustic-series-repository'
import type {GetAcousticSeriesResponse} from '../../../api/acoustic-series-repository'
import type {RunDspAssemblyResponse} from '../../../api/dsp-execution-repository'
import type {GetDspVisualizationResponse} from '../../../api/dsp-visualization-repository'
import {toDspSelector, toSeriesSelector, type DisplayType} from '../../../model/calculations'
import type {
    OperationsSpectrumSeries,
    OperationsSeriesAxisUnit,
} from '../../../model/acoustic-series'
import {filterEntriesForAggregate} from '../../../utils/aggregate-filter'
import {useAssemblies} from '../../../hooks/useAssemblies'
import {useCapabilities} from '../../../hooks/useCapabilities'
import {useOperationsAcousticsSelection} from '../../../hooks/useOperationsAcousticsSelection'
import {useAcousticSeries} from '../../../hooks/useAcousticSeries'
import {useRunDspAssembly} from '../../../hooks/useRunDspAssembly'
import {useDspVisualization} from '../../../hooks/useDspVisualization'
import {CalculationsGraphPanel} from './CalculationsGraphPanel'
import {CalculationsAcousticsPanel} from './CalculationsAcousticsPanel'
import {CalculationsDisplayPanel} from './CalculationsDisplayPanel'
import {CalculationsAssembliesPanel} from './CalculationsAssembliesPanel'
import {CalculationsStatePanel} from './CalculationsStatePanel'

type LastAction = 'series' | 'dsp' | 'visualization' | null

export interface RequestLogEntry {
    'Акустические данные': SpectraEntry
    'Отображение': string
    'Сборка': string | null
    request: unknown
    response: unknown
}

const DISPLAY_LABELS: Record<DisplayType, string> = {
    signal: 'Сигнал',
    spectrum: 'Спектр',
    phase: 'Фаза',
    phaseDiff: 'Разность фаз',
    autocorrelation: 'Автокорреляция',
    distribution: 'Плотность распределения',
}

function toSpectrumSeries(
    axis: {origin: number | null; step: number | null; unit: string | null},
    amplitudes: Float32Array | Float64Array,
): OperationsSpectrumSeries {
    return {
        axisUnit: (axis.unit ?? 'sample') as OperationsSeriesAxisUnit,
        origin: axis.origin ?? 0,
        step: axis.step ?? 1,
        amplitudes,
    }
}

export function OperationsCalculationsTab() {
    const {selected} = useEquipmentSelection()
    const isUnit = selected?.kind === 'unit'
    const uid = isUnit ? Number(selected.sourceId) : 0
    const unitId = isUnit ? selected.unitId : undefined

    const allEntries = useOperationsAcousticsSelection((s) => s.entries)
    const entries = filterEntriesForAggregate(allEntries, uid, unitId)

    const assembliesQuery = useAssemblies()
    const assembliesList = assembliesQuery.data ?? []

    const capabilities = useCapabilities()

    const [displayType, setDisplayType] = useState<DisplayType>('signal')
    const [selectedEntryKey, setSelectedEntryKey] = useState<string | null>(null)
    const [checkedEntryKeys, setCheckedEntryKeys] = useState<Set<string>>(new Set())
    const [selectedAssemblyId, setSelectedAssemblyId] = useState<number | null>(null)
    const [lastAction, setLastAction] = useState<LastAction>(null)
    const [logEntries, setLogEntries] = useState<RequestLogEntry[]>([])

    const selectedEntry = entries.find((e) => e.key === selectedEntryKey) ?? null
    const selectedAssembly =
        assembliesList.find((a) => a.id === selectedAssemblyId) ?? null

    // Сбрасываем выделение, если запись исчезла из списка
    useEffect(() => {
        if (selectedEntryKey !== null && !entries.some((e) => e.key === selectedEntryKey)) {
            setSelectedEntryKey(null)
        }
    }, [entries, selectedEntryKey])

    const seriesMutation = useAcousticSeries()
    const dspMutation = useRunDspAssembly()
    const visualizationMutation = useDspVisualization()

    const activeMutation =
        lastAction === 'series'
            ? seriesMutation
            : lastAction === 'dsp'
              ? dspMutation
              : lastAction === 'visualization'
                ? visualizationMutation
                : null

    const isPending = activeMutation?.isPending ?? false
    const error = activeMutation?.error ?? null

    // Маппинг displayType → API kind и options для getDspVisualization
    const VISUALIZATION_CONFIG: Record<
        string,
        {kind: string; options: Record<string, unknown>; capability: keyof typeof capabilities}
    > = {
        phase: {
            kind: 'phase',
            options: {amplLevel: 0.5},
            capability: 'phaseVisualizationEnabled',
        },
        phaseDiff: {
            kind: 'phaseDifference',
            options: {amplLevel: 0.5},
            capability: 'phaseDiffVisualizationEnabled',
        },
        autocorrelation: {
            kind: 'autocorrelation',
            options: {biased: true, normalized: true},
            capability: 'autocorrelationEnabled',
        },
        distribution: {
            kind: 'density',
            options: {},
            capability: 'densityEnabled',
        },
    }

    const vizConfig = VISUALIZATION_CONFIG[displayType]

    // Определяем, какое действие доступно по capabilities
    const actionEnabled = vizConfig
        ? (capabilities[vizConfig.capability] as boolean)
        : selectedAssembly !== null
          ? capabilities.dspInlineEnabled
          : capabilities.rawSeriesEnabled

    const startDisabled = selectedEntry === null || !actionEnabled

    function addLogEntry(entry: RequestLogEntry) {
        setLogEntries((prev) => [...prev, entry])
    }

    function handleStart() {
        if (selectedEntry === null || !isUnit) return

        const logBase = {
            'Акустические данные': selectedEntry,
            'Отображение': DISPLAY_LABELS[displayType],
            'Сборка': selectedAssembly?.name ?? null,
        }

        if (vizConfig) {
            // Сценарий 1: visualization → getDspVisualization (сборка игнорируется)
            const requestData = {
                uid,
                unitId: unitId ?? '',
                kind: vizConfig.kind,
                options: vizConfig.options,
                records: [toDspSelector(selectedEntry)],
            }
            console.log(`[API →] getDspVisualization (${vizConfig.kind})`, requestData)
            setLastAction('visualization')
            visualizationMutation.mutate(requestData, {
                onSuccess: (data) => {
                    console.log(`[API ←] getDspVisualization (${vizConfig.kind})`, data)
                    addLogEntry({...logBase, request: requestData, response: data})
                },
                onError: (err) => {
                    console.error(`[API ✕] getDspVisualization (${vizConfig.kind})`, err)
                    addLogEntry({
                        ...logBase,
                        request: requestData,
                        response: {error: err.message},
                    })
                },
            })
            return
        }

        if (selectedAssembly !== null) {
            // Сценарий 3: signal/spectrum + сборка → runDspAssembly
            const requestData = {
                uid,
                unitId: unitId ?? '',
                assemblyId: selectedAssembly.id,
                expectedRevision: selectedAssembly.revision,
                entries: [selectedEntry],
            }
            console.log('[API →] runDspAssembly', requestData)
            setLastAction('dsp')
            dspMutation.mutate(requestData, {
                onSuccess: (data) => {
                    console.log('[API ←] runDspAssembly', data)
                    addLogEntry({...logBase, request: requestData, response: data})
                },
                onError: (err) => {
                    console.error('[API ✕] runDspAssembly', err)
                    addLogEntry({
                        ...logBase,
                        request: requestData,
                        response: {error: err.message},
                    })
                },
            })
            return
        }

        // Сценарий 2: signal/spectrum без сборки → getAcousticSeries
        const requestData = {
            uid,
            unitId: unitId ?? undefined,
            view: 'full' as const,
            records: [toSeriesSelector(selectedEntry)],
        }
        console.log('[API →] getAcousticSeries', requestData)
        setLastAction('series')
        seriesMutation.mutate(requestData, {
            onSuccess: (data) => {
                console.log('[API ←] getAcousticSeries', data)
                addLogEntry({...logBase, request: requestData, response: data})
            },
            onError: (err) => {
                console.error('[API ✕] getAcousticSeries', err)
                addLogEntry({
                    ...logBase,
                    request: requestData,
                    response: {error: err.message},
                })
            },
        })
    }

    function handleSaveLogs() {
        if (logEntries.length === 0) return
        const data = JSON.stringify(logEntries, null, 2)
        const blob = new Blob([data], {type: 'application/json'})
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        const now = new Date()
        const dateStr = now.toISOString().slice(0, 16).replace('T', '_').replace(':', '-')
        a.download = `SP_requests_${dateStr}.json`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
    }

    // Строим данные для графика в зависимости от активного действия
    let graphData: OperationsSpectrumSeries | null = null
    let rawData: unknown = null
    let yLabel = 'Амплитуда'
    let stateStatus: string | null = null
    let stateRunId: string | null = null
    let stateCacheRetained: boolean | null = null
    let stateSaveSupported: boolean | null = null
    let stateFailuresCount: number | null = null

    if (activeMutation?.isSuccess) {
        const data = activeMutation.data

        if (lastAction === 'series') {
            const response = data as GetAcousticSeriesResponse
            const item = response.series[0]
            if (item && item.sampleCount > 0) {
                try {
                    const amplitudes = decodeFloatPayload(
                        item.payloadBase64,
                        item.encoding,
                        item.sampleCount,
                        item.payloadSha256,
                    )
                    graphData = toSpectrumSeries(item.axis, amplitudes)
                } catch (e) {
                    rawData = {decodeError: String(e), response: data}
                }
            } else {
                rawData = data
            }
            stateStatus = response.status
        } else if (lastAction === 'dsp') {
            const response = data as RunDspAssemblyResponse
            stateStatus = response.status
            stateRunId = response.runId
            stateCacheRetained = response.cacheRetained
            stateSaveSupported = response.saveSupported
            stateFailuresCount = response.failures.length

            if (
                response.status === 'PREVIEW_READY' &&
                response.results[0] &&
                response.inlineResults[0]
            ) {
                const result = response.results[0]
                const inline = response.inlineResults[0]
                try {
                    const amplitudes = decodeFloatPayload(
                        inline.values.payloadBase64,
                        inline.values.encoding,
                        inline.values.sampleCount,
                        inline.values.payloadSha256,
                    )
                    graphData = toSpectrumSeries(result.axis, amplitudes)
                    yLabel = result.acsType === 1 ? 'Амплитуда, спектр' : 'Амплитуда'
                } catch (e) {
                    rawData = {decodeError: String(e), response: data}
                }
            } else {
                rawData = data
            }
        } else if (lastAction === 'visualization') {
            const response = data as GetDspVisualizationResponse
            stateStatus = response.status
            const item = response.series[0]
            if (item && item.sampleCount > 0) {
                try {
                    const amplitudes = decodeFloatPayload(
                        item.payloadBase64,
                        item.encoding,
                        item.sampleCount,
                        item.payloadSha256,
                    )
                    graphData = toSpectrumSeries(item.axis, amplitudes)
                    const LABELS: Record<string, string> = {
                        phase: 'Фаза, град',
                        phaseDiff: 'Разность фаз, град',
                        autocorrelation: 'Автокорреляция',
                        distribution: 'Плотность распределения',
                    }
                    yLabel = LABELS[displayType] ?? 'Амплитуда'
                } catch (e) {
                    rawData = {decodeError: String(e), response: data}
                }
            } else {
                rawData = data
            }
        }
    }

    return (
        <TabsContent value="calculations" className="flex h-full w-full flex-col gap-4">
            <div className="min-h-0 flex-1">
                <div className="flex h-full gap-4">
                    <div className="flex min-w-0 min-h-0 flex-1 flex-col">
                        <CalculationsGraphPanel
                            isPending={isPending}
                            error={error}
                            graphData={graphData}
                            yLabel={yLabel}
                            rawData={rawData}
                        />
                    </div>

                    <div className="flex h-full min-w-125 flex-col gap-2 rounded-xl bg-white px-4 py-2 shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
                        <CalculationsAcousticsPanel
                            entries={entries}
                            selectedKey={selectedEntryKey}
                            onSelect={setSelectedEntryKey}
                            checkedKeys={checkedEntryKeys}
                            onToggleCheck={(key, checked) => {
                                setCheckedEntryKeys((prev) => {
                                    const next = new Set(prev)
                                    if (checked) next.add(key)
                                    else next.delete(key)
                                    return next
                                })
                            }}
                        />

                        <CalculationsDisplayPanel
                            value={displayType}
                            onChange={setDisplayType}
                            onStart={handleStart}
                            startDisabled={startDisabled}
                            isPending={isPending}
                            onSaveLogs={handleSaveLogs}
                            hasLogs={logEntries.length > 0}
                        />

                        <CalculationsAssembliesPanel
                            assemblies={assembliesList}
                            isPending={assembliesQuery.isPending}
                            isError={assembliesQuery.isError}
                            onRetry={() => void assembliesQuery.refetch()}
                            selectedId={selectedAssemblyId}
                            onSelect={setSelectedAssemblyId}
                        />

                        <CalculationsStatePanel
                            isPending={isPending}
                            status={stateStatus}
                            runId={stateRunId}
                            cacheRetained={stateCacheRetained}
                            saveSupported={stateSaveSupported}
                            failuresCount={stateFailuresCount}
                        />
                    </div>
                </div>
            </div>
        </TabsContent>
    )
}
