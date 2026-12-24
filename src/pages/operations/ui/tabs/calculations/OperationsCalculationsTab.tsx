import {useEffect, useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import type {SpectraEntry} from '@/features/measurement-selection'
import {TabsContent} from '@/shared/ui/tabs'

import {decodeFloatPayload} from '../../api/acoustic-series-repository'
import type {GetAcousticSeriesResponse} from '../../api/acoustic-series-repository'
import type {RunDspAssemblyResponse} from '../../api/dsp-execution-repository'
import type {GetDspVisualizationResponse} from '../../api/dsp-visualization-repository'
import {toDspSelector, toSeriesSelector, type DisplayType} from '../../model/calculations'
import {filterEntriesForAggregate} from '../../utils/aggregate-filter'
import {useAssemblies} from '../../hooks/useAssemblies'
import {useCapabilities} from '../../hooks/useCapabilities'
import {useOperationsAcousticsSelection} from '../../hooks/useOperationsAcousticsSelection'
import {useAcousticSeries} from '../../hooks/useAcousticSeries'
import {useRunDspAssembly} from '../../hooks/useRunDspAssembly'
import {useDspVisualization} from '../../hooks/useDspVisualization'
import {CalculationsGraphPanel} from './CalculationsGraphPanel'
import {CalculationsAcousticsPanel} from './CalculationsAcousticsPanel'
import {CalculationsDisplayPanel} from './CalculationsDisplayPanel'
import {CalculationsAssembliesPanel} from './CalculationsAssembliesPanel'
import {CalculationsStatePanel} from './CalculationsStatePanel'
import {RequestLog, type RequestLogEntry} from './RequestLog'
import type {GraphSeriesData} from './OperationsGraph'

type LastAction = 'series' | 'dsp' | 'visualization' | null

let logIdCounter = 0

function makeLogEntry(
    method: string,
    direction: RequestLogEntry['direction'],
    data: unknown,
): RequestLogEntry {
    logIdCounter += 1
    return {
        id: logIdCounter,
        timestamp: new Date().toLocaleTimeString('ru-RU'),
        method,
        direction,
        data,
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

    // Определяем, какое действие доступно по capabilities
    const actionEnabled =
        displayType === 'phase'
            ? capabilities.phaseVisualizationEnabled
            : selectedAssembly !== null
              ? capabilities.dspInlineEnabled
              : capabilities.rawSeriesEnabled

    const startDisabled = selectedEntry === null || !actionEnabled

    function addLog(entry: RequestLogEntry) {
        setLogEntries((prev) => [...prev, entry])
    }

    function handleStart() {
        if (selectedEntry === null || !isUnit) return

        if (displayType === 'phase') {
            // Сценарий 1: phase → getDspVisualization (сборка игнорируется)
            const requestData = {
                uid,
                unitId: unitId ?? '',
                kind: 'phase',
                options: {amplLevel: 0.5},
                records: [toDspSelector(selectedEntry)],
            }
            addLog(makeLogEntry('getDspVisualization', 'request', requestData))
            setLastAction('visualization')
            visualizationMutation.mutate(requestData, {
                onSuccess: (data) =>
                    addLog(makeLogEntry('getDspVisualization', 'response', data)),
                onError: (err) =>
                    addLog(
                        makeLogEntry('getDspVisualization', 'error', {
                            message: err.message,
                            stack: err.stack,
                        }),
                    ),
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
            addLog(makeLogEntry('runDspAssembly', 'request', requestData))
            setLastAction('dsp')
            dspMutation.mutate(requestData, {
                onSuccess: (data) =>
                    addLog(makeLogEntry('runDspAssembly', 'response', data)),
                onError: (err) =>
                    addLog(
                        makeLogEntry('runDspAssembly', 'error', {
                            message: err.message,
                            stack: err.stack,
                        }),
                    ),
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
        addLog(makeLogEntry('getAcousticSeries', 'request', requestData))
        setLastAction('series')
        seriesMutation.mutate(requestData, {
            onSuccess: (data) =>
                addLog(makeLogEntry('getAcousticSeries', 'response', data)),
            onError: (err) =>
                addLog(
                    makeLogEntry('getAcousticSeries', 'error', {
                        message: err.message,
                        stack: err.stack,
                    }),
                ),
        })
    }

    // Строим данные для графика в зависимости от активного действия
    let graphData: GraphSeriesData | null = null
    let rawData: unknown = null
    let yLabel = 'Амплитуда'
    let stateStatus: string | null = null
    let stateRunId: string | null = null
    let stateCacheRetained: boolean | null = null
    let stateSaveSupported: boolean | null = null
    let stateFailuresCount: number | null = null

    if (activeMutation?.isSuccess) {
        const data = activeMutation.data
        console.log('[Calculations] mutation success, lastAction:', lastAction, 'data:', data)

        if (lastAction === 'series') {
            const response = data as GetAcousticSeriesResponse
            const item = response.series[0]
            console.log('[Calculations] series item:', item)
            if (item && item.sampleCount > 0) {
                try {
                    const amplitudes = decodeFloatPayload(
                        item.payloadBase64,
                        item.encoding,
                        item.sampleCount,
                        item.payloadSha256,
                    )
                    console.log('[Calculations] decoded amplitudes length:', amplitudes.length)
                    graphData = {
                        axis: {
                            origin: item.axis.origin,
                            step: item.axis.step,
                            unit: item.axis.unit,
                        },
                        amplitudes,
                    }
                    console.log('[Calculations] graphData set:', graphData)
                } catch (e) {
                    console.error('[Calculations] decode error:', e)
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
                    graphData = {
                        axis: {
                            origin: result.axis.origin,
                            step: result.axis.step,
                            unit: result.axis.unit,
                        },
                        amplitudes,
                    }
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
                    graphData = {
                        axis: {
                            origin: item.axis.origin,
                            step: item.axis.step,
                            unit: item.axis.unit,
                        },
                        amplitudes,
                    }
                    yLabel = 'Фаза, град'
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
                    <div className="flex min-h-0 flex-1 flex-col gap-2">
                        <CalculationsGraphPanel
                            onStart={handleStart}
                            startDisabled={startDisabled}
                            isPending={isPending}
                            error={error}
                            graphData={graphData}
                            yLabel={yLabel}
                            rawData={rawData}
                        />
                        <RequestLog entries={logEntries} />
                    </div>

                    <div className="flex h-full min-w-125 flex-col gap-2 rounded-xl bg-white px-4 py-2 shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
                        <CalculationsAcousticsPanel
                            entries={entries}
                            selectedKey={selectedEntryKey}
                            onSelect={setSelectedEntryKey}
                        />

                        <CalculationsDisplayPanel
                            value={displayType}
                            onChange={setDisplayType}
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
