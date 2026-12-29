import {useState} from 'react'

import type {SpectraEntry} from '@/features/measurement-selection'

import {getAcousticSeries} from '../api/acoustic-series-repository'
import {runDspAssembly} from '../api/dsp-execution-repository'
import {getDspVisualization} from '../api/dsp-visualization-repository'
import type {AssemblyRecord} from '../model/assembly'
import type {DisplayType} from '../model/calculations'
import {
    DISPLAY_LABELS,
    buildGraphRequest,
    initialRequestState,
    isGraphRequestEnabled,
    type GraphRequestInput,
    type RequestLogEntry,
    type RequestState,
    type StateInfo,
} from '../model/calculations-graph'
import {mapGraphResponse, mapStateInfo} from '../model/calculations-graph-response'
import type {CapabilityFlags} from './useCapabilities'

export interface UseGraphRequestsContext {
    uid: number
    unitId: string | undefined
    selectedEntry: SpectraEntry | null
    selectedAssembly: AssemblyRecord | null
    capabilities: CapabilityFlags
    onLogEntry: (entry: RequestLogEntry) => void
    onStateInfo: (info: StateInfo) => void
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

    function changeDisplayType(slot: 1 | 2, value: DisplayType) {
        if (slot === 1) {
            setDisplayType1(value)
            setReq1(initialRequestState)
        } else {
            setDisplayType2(value)
            setReq2(initialRequestState)
        }
    }

    async function runRequest(displayType: DisplayType, slot: 1 | 2) {
        if (selectedEntry === null || uid <= 0 || displayType === 'none') return
        const setReq = slot === 1 ? setReq1 : setReq2

        const input: GraphRequestInput = {
            uid,
            unitId,
            entry: selectedEntry,
            assembly: selectedAssembly,
            displayType,
        }
        if (!isGraphRequestEnabled(input, capabilities)) {
            console.warn(
                `[Calculations] display type "${displayType}" disabled by capabilities, slot ${slot} skipped`,
            )
            return
        }
        const request = buildGraphRequest(input)
        if (request === null) return

        const logBase = {
            'Акустические данные': selectedEntry,
            'Отображение': DISPLAY_LABELS[displayType],
            'Сборка': request.kind === 'visualization' ? null : (selectedAssembly?.name ?? null),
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
            console.log(`[API ←] ${request.method}`, response)
            setReq({isPending: false, kind: request.kind, data: response, error: null})
            onLogEntry({...logBase, request: request.params, response})
            onStateInfo(mapStateInfo(request.kind, response))
        } catch (err) {
            const error = err instanceof Error ? err : new Error(String(err))
            console.error(`[API ✕] ${request.method}`, error)
            setReq({isPending: false, kind: request.kind, data: null, error})
            onLogEntry({...logBase, request: request.params, response: {error: error.message}})
        }
    }

    const isPending = req1.isPending || req2.isPending
    const startDisabled1 = selectedEntry === null || displayType1 === 'none'
    const startDisabled2 = selectedEntry === null || displayType2 === 'none'

    return {
        displayType1,
        displayType2,
        changeDisplayType,
        runRequest,
        req1,
        req2,
        isPending,
        startDisabled1,
        startDisabled2,
        graph1: mapGraphResponse(req1, displayType1),
        graph2: mapGraphResponse(req2, displayType2),
    }
}
