import {useRef, useState} from 'react'

import {getAcousticSeries} from '../api/acoustic-series-repository'
import {runDspAssembly} from '../api/dsp-execution-repository'
import {getDspVisualization} from '../api/dsp-visualization-repository'
import type {AssemblyRecord} from '../model/assembly'
import type {DisplayType} from '../model/calculations'
import {
    DISPLAY_LABELS,
    buildGraphRequest,
    initialRequestState,
    initialStateInfo,
    isGraphRequestEnabled,
    type GraphRequest,
    type GraphRequestInput,
    type RequestLogEntry,
    type RequestState,
    type StateInfo,
} from '../model/calculations-graph'
import {mapGraphResponse, mapStateInfo} from '../model/calculations-graph-response'
import type {OperationsSpectraEntry} from '../model/canonical-acoustics'
import type {CapabilityFlags} from './useCapabilities'

export interface UseGraphRequestsContext {
    uid: number
    unitId: string | undefined
    selectedEntry: OperationsSpectraEntry | null
    selectedAssembly: AssemblyRecord | null
    capabilities: CapabilityFlags
    onLogEntry?: (entry: RequestLogEntry) => void
    onStateInfo: (info: StateInfo) => void
}

export interface GraphRequestSource {
    entry: OperationsSpectraEntry | null
    assembly: AssemblyRecord | null
}

function asError(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error))
}

/**
 * Оркестрация запросов графиков вкладки «Расчёты»: состояние двух слотов,
 * вызовы API-репозиториев, логи. Построение запросов и разбор ответов
 * вынесены в чистые модели (calculations-graph, calculations-graph-response),
 * поэтому они покрываются юнит-тестами без React и JSX.
 */
export function useGraphRequests(context: UseGraphRequestsContext) {
    const {uid, unitId, selectedEntry, selectedAssembly, capabilities, onLogEntry, onStateInfo} =
        context

    const [displayType1, setDisplayType1] = useState<DisplayType>('none')
    const [displayType2, setDisplayType2] = useState<DisplayType>('none')
    const [req1, setReq1] = useState<RequestState>(initialRequestState)
    const [req2, setReq2] = useState<RequestState>(initialRequestState)
    const requestIds = useRef<Record<1 | 2, number>>({1: 0, 2: 0})

    function changeDisplayType(slot: 1 | 2, value: DisplayType) {
        if (slot === 1) {
            setDisplayType1(value)
        } else {
            setDisplayType2(value)
        }
        void runRequest(value, slot)
    }

    async function runRequest(
        displayType: DisplayType,
        slot: 1 | 2,
        source: GraphRequestSource = {entry: selectedEntry, assembly: selectedAssembly},
    ) {
        const setReq = slot === 1 ? setReq1 : setReq2
        const requestId = ++requestIds.current[slot]
        const entry = source.entry
        const assembly = source.assembly

        if (entry === null || uid <= 0 || displayType === 'none') {
            setReq(initialRequestState)
            onStateInfo(initialStateInfo)
            return
        }

        const input: GraphRequestInput = {
            uid,
            unitId,
            entry,
            assembly,
            displayType,
        }
        if (!isGraphRequestEnabled(input, capabilities)) {
            console.warn(
                `[Calculations] display type "${displayType}" disabled by capabilities, slot ${slot} skipped`,
            )
            setReq(initialRequestState)
            onStateInfo(initialStateInfo)
            return
        }

        let request: GraphRequest | null
        try {
            request = buildGraphRequest(input)
        } catch (error) {
            const exception = asError(error)
            setReq({isPending: false, kind: null, data: null, error: exception})
            onStateInfo({...initialStateInfo, status: 'ERROR', displayReason: exception.message})
            return
        }
        if (request === null) {
            setReq(initialRequestState)
            onStateInfo(initialStateInfo)
            return
        }

        const logBase = {
            'Акустические данные': entry,
            Отображение: DISPLAY_LABELS[displayType],
            Сборка: request.kind === 'visualization' ? null : (assembly?.name ?? null),
        }

        setReq({isPending: true, kind: request.kind, data: null, error: null})
        console.log(`[API →] ${request.method}`, request.params)
        try {
            let response: unknown
            if (request.kind === 'series') {
                response = await getAcousticSeries(request.params)
            } else if (request.kind === 'dsp') {
                response = await runDspAssembly(request.params)
            } else {
                response = await getDspVisualization(request.params)
            }
            if (requestIds.current[slot] !== requestId) return
            console.log(`[API ←] ${request.method}`, response)
            setReq({isPending: false, kind: request.kind, data: response, error: null})
            onLogEntry?.({...logBase, request: request.params, response})
            onStateInfo(mapStateInfo(request.kind, response))
        } catch (err) {
            if (requestIds.current[slot] !== requestId) return
            const error = asError(err)
            console.error(`[API ✕] ${request.method}`, error)
            setReq({isPending: false, kind: request.kind, data: null, error})
            onLogEntry?.({...logBase, request: request.params, response: {error: error.message}})
            onStateInfo({...initialStateInfo, status: 'ERROR', displayReason: error.message})
        }
    }

    function refreshGraphs(source: GraphRequestSource) {
        void runRequest(displayType1, 1, source)
        void runRequest(displayType2, 2, source)
    }

    const hasSource = selectedEntry !== null && uid > 0
    const emptyGraph = mapGraphResponse(initialRequestState)
    const pending1 = hasSource && displayType1 !== 'none' && req1.isPending
    const pending2 = hasSource && displayType2 !== 'none' && req2.isPending

    return {
        displayType1,
        displayType2,
        changeDisplayType,
        refreshGraphs,
        isPending: pending1 || pending2,
        pending1,
        pending2,
        error1: req1.error,
        error2: req2.error,
        graph1: hasSource && displayType1 !== 'none' ? mapGraphResponse(req1) : emptyGraph,
        graph2: hasSource && displayType2 !== 'none' ? mapGraphResponse(req2) : emptyGraph,
    }
}
