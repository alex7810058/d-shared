import {useEffect, useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import type {SpectraEntry} from '@/features/measurement-selection'
import {TabsContent} from '@/shared/ui/tabs'

import {
    decodeFloatPayload,
    getAcousticSeries,
    type GetAcousticSeriesParams,
    type GetAcousticSeriesResponse,
} from '../../../api/acoustic-series-repository'
import {
    runDspAssembly,
    type RunDspAssemblyInput,
    type RunDspAssemblyResponse,
} from '../../../api/dsp-execution-repository'
import {
    getDspVisualization,
    type GetDspVisualizationParams,
    type GetDspVisualizationResponse,
    type VisualizationKind,
} from '../../../api/dsp-visualization-repository'
import {toDspSelector, toSeriesSelector, type DisplayType} from '../../../model/calculations'
import type {
    OperationsSpectrumSeries,
    OperationsSeriesAxisUnit,
} from '../../../model/acoustic-series'
import {filterEntriesForAggregate} from '../../../utils/aggregate-filter'
import {useAssemblies} from '../../../hooks/useAssemblies'
import {useCapabilities} from '../../../hooks/useCapabilities'
import {useOperationsAcousticsSelection} from '../../../hooks/useOperationsAcousticsSelection'
import {CalculationsGraphPanel} from './CalculationsGraphPanel'
import {CalculationsAcousticsPanel} from './CalculationsAcousticsPanel'
import {CalculationsDisplayPanel} from './CalculationsDisplayPanel'
import {CalculationsAssembliesPanel} from './CalculationsAssembliesPanel'
import {CalculationsStatePanel} from './CalculationsStatePanel'

export interface RequestLogEntry {
    'Акустические данные': SpectraEntry
    'Отображение': string
    'Сборка': string | null
    request: unknown
    response: unknown
}

type RequestKind = 'series' | 'dsp' | 'visualization'

interface RequestState {
    isPending: boolean
    kind: RequestKind | null
    data: unknown
    error: Error | null
}

const initialRequestState: RequestState = {
    isPending: false,
    kind: null,
    data: null,
    error: null,
}

interface StateInfo {
    status: string | null
    runId: string | null
    cacheRetained: boolean | null
    saveSupported: boolean | null
    failuresCount: number | null
}

const initialStateInfo: StateInfo = {
    status: null,
    runId: null,
    cacheRetained: null,
    saveSupported: null,
    failuresCount: null,
}

const DISPLAY_LABELS: Record<DisplayType, string> = {
    none: 'Не выбрано',
    signal: 'Сигнал',
    spectrum: 'Спектр',
    phase: 'Фаза',
    phaseDiff: 'Разность фаз',
    autocorrelation: 'Автокорреляция',
    distribution: 'Плотность распределения',
}

const VISUALIZATION_LABELS: Record<string, string> = {
    phase: 'Фаза, град',
    phaseDiff: 'Разность фаз, град',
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

function deriveGraph(
    req: RequestState,
    displayType: DisplayType,
): {graphData: OperationsSpectrumSeries | null; yLabel: string} {
    const fallback = {graphData: null, yLabel: 'Амплитуда'}
    if (!req.data || !req.kind) return fallback

    if (req.kind === 'series') {
        const item = (req.data as GetAcousticSeriesResponse).series[0]
        if (!item || item.sampleCount <= 0) return fallback
        try {
            const amplitudes = decodeFloatPayload(
                item.payloadBase64,
                item.encoding,
                item.sampleCount,
                item.payloadSha256,
            )
            return {graphData: toSpectrumSeries(item.axis, amplitudes), yLabel: 'Амплитуда'}
        } catch {
            return fallback
        }
    }

    if (req.kind === 'dsp') {
        const response = req.data as RunDspAssemblyResponse
        const result = response.results[0]
        const inline = response.inlineResults[0]
        if (response.status !== 'PREVIEW_READY' || !result || !inline) return fallback
        try {
            const amplitudes = decodeFloatPayload(
                inline.values.payloadBase64,
                inline.values.encoding,
                inline.values.sampleCount,
                inline.values.payloadSha256,
            )
            return {
                graphData: toSpectrumSeries(result.axis, amplitudes),
                yLabel: result.acsType === 1 ? 'Амплитуда, спектр' : 'Амплитуда',
            }
        } catch {
            return fallback
        }
    }

    const item = (req.data as GetDspVisualizationResponse).series[0]
    if (!item || item.sampleCount <= 0) return fallback
    try {
        const amplitudes = decodeFloatPayload(
            item.payloadBase64,
            item.encoding,
            item.sampleCount,
            item.payloadSha256,
        )
        return {
            graphData: toSpectrumSeries(item.axis, amplitudes),
            yLabel: VISUALIZATION_LABELS[displayType] ?? 'Амплитуда',
        }
    } catch {
        return fallback
    }
}

function extractStateInfo(kind: RequestKind, data: unknown): StateInfo {
    if (kind === 'dsp') {
        const r = data as RunDspAssemblyResponse
        return {
            status: r.status,
            runId: r.runId,
            cacheRetained: r.cacheRetained,
            saveSupported: r.saveSupported,
            failuresCount: r.failures.length,
        }
    }
    if (kind === 'series') {
        return {...initialStateInfo, status: (data as GetAcousticSeriesResponse).status}
    }
    if (kind === 'visualization') {
        return {...initialStateInfo, status: (data as GetDspVisualizationResponse).status}
    }
    return initialStateInfo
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

    const [displayType1, setDisplayType1] = useState<DisplayType>('none')
    const [displayType2, setDisplayType2] = useState<DisplayType>('none')
    const [selectedEntryKey, setSelectedEntryKey] = useState<string | null>(null)
    const [checkedEntryKeys, setCheckedEntryKeys] = useState<Set<string>>(new Set())
    const [selectedAssemblyId, setSelectedAssemblyId] = useState<number | null>(null)
    const [req1, setReq1] = useState<RequestState>(initialRequestState)
    const [req2, setReq2] = useState<RequestState>(initialRequestState)
    const [stateInfo, setStateInfo] = useState<StateInfo>(initialStateInfo)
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

    // Маппинг displayType → API kind и options для getDspVisualization
    const VISUALIZATION_CONFIG: Record<
        string,
        {kind: VisualizationKind; options: Record<string, unknown>; capability: keyof typeof capabilities}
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

    const isPending = req1.isPending || req2.isPending
    const startDisabled =
        selectedEntry === null || (displayType1 === 'none' && displayType2 === 'none')

    function changeDisplayType(slot: 1 | 2, value: DisplayType) {
        if (slot === 1) {
            setDisplayType1(value)
            setReq1(initialRequestState)
        } else {
            setDisplayType2(value)
            setReq2(initialRequestState)
        }
    }

    function closeGraph(slot: 1 | 2) {
        changeDisplayType(slot, 'none')
    }

    function addLogEntry(entry: RequestLogEntry) {
        setLogEntries((prev) => [...prev, entry])
    }

    async function runRequest(displayType: DisplayType, slot: 1 | 2) {
        if (selectedEntry === null || !isUnit || displayType === 'none') return
        const setReq = slot === 1 ? setReq1 : setReq2

        const vizConfig = VISUALIZATION_CONFIG[displayType]
        const enabled = vizConfig
            ? (capabilities[vizConfig.capability] as boolean)
            : selectedAssembly !== null
              ? capabilities.dspInlineEnabled
              : capabilities.rawSeriesEnabled
        if (!enabled) {
            console.warn(
                `[Calculations] display type "${displayType}" disabled by capabilities, slot ${slot} skipped`,
            )
            return
        }

        const logBase = {
            'Акустические данные': selectedEntry,
            'Отображение': DISPLAY_LABELS[displayType],
            'Сборка': vizConfig ? null : (selectedAssembly?.name ?? null),
        }

        let kind: RequestKind
        let method: string
        let requestData: unknown
        if (vizConfig) {
            kind = 'visualization'
            method = 'getDspVisualization'
            requestData = {
                uid,
                unitId: unitId ?? '',
                kind: vizConfig.kind,
                options: vizConfig.options,
                records: [toDspSelector(selectedEntry)],
            }
        } else if (selectedAssembly !== null) {
            kind = 'dsp'
            method = 'runDspAssembly'
            requestData = {
                uid,
                unitId: unitId ?? '',
                assemblyId: selectedAssembly.id,
                expectedRevision: selectedAssembly.revision,
                entries: [selectedEntry],
            }
        } else {
            kind = 'series'
            method = 'getAcousticSeries'
            requestData = {
                uid,
                unitId: unitId ?? undefined,
                view: 'full' as const,
                records: [toSeriesSelector(selectedEntry)],
            }
        }

        setReq({isPending: true, kind, data: null, error: null})
        console.log(`[API →] ${method}`, requestData)
        try {
            let response: unknown
            if (kind === 'visualization') {
                response = await getDspVisualization(requestData as GetDspVisualizationParams)
            } else if (kind === 'dsp') {
                response = await runDspAssembly(requestData as RunDspAssemblyInput)
            } else {
                response = await getAcousticSeries(requestData as GetAcousticSeriesParams)
            }
            console.log(`[API ←] ${method}`, response)
            setReq({isPending: false, kind, data: response, error: null})
            addLogEntry({...logBase, request: requestData, response})
            setStateInfo(extractStateInfo(kind, response))
        } catch (err) {
            const error = err instanceof Error ? err : new Error(String(err))
            console.error(`[API ✕] ${method}`, error)
            setReq({isPending: false, kind, data: null, error})
            addLogEntry({...logBase, request: requestData, response: {error: error.message}})
        }
    }

    function handleStart() {
        void runRequest(displayType1, 1)
        void runRequest(displayType2, 2)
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

    const graph1 = deriveGraph(req1, displayType1)
    const graph2 = deriveGraph(req2, displayType2)

    return (
        <TabsContent value="calculations" className="flex h-full w-full flex-col gap-4">
            <div className="min-h-0 flex-1">
                <div className="flex h-full gap-4">
                    <div className="flex min-w-0 min-h-0 flex-1 flex-col gap-2">
                        <CalculationsGraphPanel
                            title={DISPLAY_LABELS[displayType1]}
                            isPending={req1.isPending}
                            graphData={graph1.graphData}
                            yLabel={graph1.yLabel}
                            onClose={() => closeGraph(1)}
                        />
                        <CalculationsGraphPanel
                            title={DISPLAY_LABELS[displayType2]}
                            isPending={req2.isPending}
                            graphData={graph2.graphData}
                            yLabel={graph2.yLabel}
                            onClose={() => closeGraph(2)}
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
                            value1={displayType1}
                            onChange1={(v) => changeDisplayType(1, v)}
                            value2={displayType2}
                            onChange2={(v) => changeDisplayType(2, v)}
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
                            status={stateInfo.status}
                            runId={stateInfo.runId}
                            cacheRetained={stateInfo.cacheRetained}
                            saveSupported={stateInfo.saveSupported}
                            failuresCount={stateInfo.failuresCount}
                        />
                    </div>
                </div>
            </div>
        </TabsContent>
    )
}
