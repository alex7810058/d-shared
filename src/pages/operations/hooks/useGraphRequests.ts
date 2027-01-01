import {useQuery, useQueryClient, type UseQueryResult} from '@tanstack/react-query'
import {useState} from 'react'

import {executeGraphRequest, type GraphResponse} from '../api/graph-request-repository'
import {operationsQueryKeys} from '../api/operations-query-keys'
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
}

export interface GraphRequestSource {
    entry: OperationsSpectraEntry | null
    assembly: AssemblyRecord | null
}

type GraphSlot = 1 | 2
type LogEntryHandler = (entry: RequestLogEntry) => void

interface GraphSlotResult {
    query: UseQueryResult<GraphResponse, Error>
    request: GraphRequest | null
    error: Error | null
    enabled: boolean
}

interface ResolvedGraphRequest {
    request: GraphRequest | null
    error: Error | null
}

function asError(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error))
}

function createGraphInput(
    displayType: DisplayType,
    source: GraphRequestSource,
    uid: number,
    unitId: string | undefined,
): GraphRequestInput | null {
    const {entry, assembly} = source
    if (!entry || uid <= 0 || displayType === 'none') return null
    return {uid, unitId, entry, assembly, displayType}
}

function resolveGraphRequest(input: GraphRequestInput | null): ResolvedGraphRequest {
    if (!input) return {request: null, error: null}
    try {
        return {request: buildGraphRequest(input), error: null}
    } catch (error) {
        return {request: null, error: asError(error)}
    }
}

function useGraphSlot(
    slot: GraphSlot,
    input: GraphRequestInput | null,
    capabilities: CapabilityFlags,
    onLogEntry: LogEntryHandler | undefined,
): GraphSlotResult {
    const {request, error: buildError} = resolveGraphRequest(input)
    const enabled = Boolean(
        input && request && !buildError && isGraphRequestEnabled(input, capabilities),
    )
    const query = useQuery<GraphResponse, Error>({
        queryKey: operationsQueryKeys.graph(slot, request),
        queryFn: async ({signal}) => {
            if (!input || !request) throw new Error('Графический запрос не построен')
            const logBase = {
                'Акустические данные': input.entry,
                Отображение: DISPLAY_LABELS[input.displayType],
                Сборка: request.kind === 'visualization' ? null : (input.assembly?.name ?? null),
            }
            try {
                signal.throwIfAborted()
                console.log(`[API →] ${request.method}`, request.params)
                const response = await executeGraphRequest(request)
                signal.throwIfAborted()
                console.log(`[API ←] ${request.method}`, response.data)
                onLogEntry?.({...logBase, request: request.params, response: response.data})
                return response
            } catch (error) {
                const exception = asError(error)
                if (!signal.aborted) {
                    console.error(`[API ✕] ${request.method}`, exception)
                    onLogEntry?.({
                        ...logBase,
                        request: request.params,
                        response: {error: exception.message},
                    })
                }
                throw exception
            }
        },
        enabled,
        retry: false,
        staleTime: 0,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    })
    return {query, request, error: buildError, enabled}
}

function toRequestState(slot: GraphSlotResult): RequestState {
    if (slot.error) {
        return {isPending: false, kind: null, data: null, error: slot.error}
    }
    if (!slot.enabled) return initialRequestState
    const {query, request} = slot
    return {
        isPending: query.isFetching,
        kind: query.data?.kind ?? request?.kind ?? null,
        data: query.isFetching || query.error ? null : (query.data?.data ?? null),
        error: query.error,
    }
}

function getStateInfo(request: RequestState): StateInfo {
    if (request.error) {
        return {...initialStateInfo, status: 'ERROR', displayReason: request.error.message}
    }
    if (request.data && request.kind) return mapStateInfo(request.kind, request.data)
    return initialStateInfo
}

function selectStateInfo(first: RequestState, second: RequestState): StateInfo {
    if (first.error || second.error) return getStateInfo(first.error ? first : second)
    return getStateInfo(first.data ? first : second)
}

export function useGraphRequests(context: UseGraphRequestsContext) {
    const {uid, unitId, selectedEntry, selectedAssembly, capabilities, onLogEntry} = context
    const [displayType1, setDisplayType1] = useState<DisplayType>('none')
    const [displayType2, setDisplayType2] = useState<DisplayType>('none')
    const queryClient = useQueryClient()
    const source: GraphRequestSource = {entry: selectedEntry, assembly: selectedAssembly}
    const slot1 = useGraphSlot(
        1,
        createGraphInput(displayType1, source, uid, unitId),
        capabilities,
        onLogEntry,
    )
    const slot2 = useGraphSlot(
        2,
        createGraphInput(displayType2, source, uid, unitId),
        capabilities,
        onLogEntry,
    )
    const req1 = toRequestState(slot1)
    const req2 = toRequestState(slot2)

    function changeDisplayType(slot: GraphSlot, value: DisplayType) {
        if (slot === 1) setDisplayType1(value)
        else setDisplayType2(value)
    }

    async function refreshGraphs() {
        await queryClient.invalidateQueries({queryKey: operationsQueryKeys.graphRoot})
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
        stateInfo: selectStateInfo(req1, req2),
        graph1: hasSource && displayType1 !== 'none' ? mapGraphResponse(req1) : emptyGraph,
        graph2: hasSource && displayType2 !== 'none' ? mapGraphResponse(req2) : emptyGraph,
    }
}
