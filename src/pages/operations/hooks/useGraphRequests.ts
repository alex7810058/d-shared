import {useQuery, type UseQueryResult} from '@tanstack/react-query'
import {useState} from 'react'

import {useSessionStore} from '@/entities/session'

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
    if (!entry || displayType === 'none') return null
    return {uid, unitId, entry, assembly, displayType}
}

function resolveGraphRequest(input: GraphRequestInput | null): ResolvedGraphRequest {
    if (!input) return {request: null, error: null}
    try {
        const request = buildGraphRequest(input)
        return request
            ? {request, error: null}
            : {
                  request: null,
                  error: new Error('Запрошенный график недоступен для выбранной записи или сборки'),
              }
    } catch (error) {
        return {request: null, error: asError(error)}
    }
}

function summarizeGraphResponse(response: GraphResponse): unknown {
    if (response.kind === 'series') {
        return {status: response.data.status, seriesCount: response.data.seriesCount}
    }
    if (response.kind === 'dsp') {
        return {
            status: response.data.status,
            displayStatus: response.data.display?.status ?? null,
            resultCount: response.data.resultCount,
            failuresCount: response.data.failures.length,
        }
    }
    return {
        status: response.data.status,
        kind: response.data.kind,
        seriesCount: response.data.seriesCount,
    }
}

function useGraphSlot(
    slot: GraphSlot,
    input: GraphRequestInput | null,
    capabilities: CapabilityFlags,
    onLogEntry: LogEntryHandler | undefined,
    userId: number | undefined,
): GraphSlotResult {
    const {request, error: buildError} = resolveGraphRequest(input)
    const enabled = Boolean(
        input && request && !buildError && isGraphRequestEnabled(input, capabilities),
    )
    const capabilityError =
        input && request && !buildError && !enabled
            ? (capabilities.error ??
              (capabilities.loaded
                  ? new Error('Запрошенный график запрещён capabilities сервера')
                  : null))
            : null
    const query = useQuery<GraphResponse, Error>({
        queryKey: operationsQueryKeys.graph(slot, request, userId),
        queryFn: async ({signal}) => {
            if (!input || !request) throw new Error('Графический запрос не построен')
            const logBase = {
                'Акустические данные': input.entry,
                Отображение: DISPLAY_LABELS[input.displayType],
                Сборка: request.kind === 'visualization' ? null : (input.assembly?.name ?? null),
            }
            try {
                signal.throwIfAborted()
                const response = await executeGraphRequest(request, signal)
                signal.throwIfAborted()
                onLogEntry?.({
                    ...logBase,
                    request: request.params,
                    response: summarizeGraphResponse(response),
                })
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
    return {query, request, error: buildError ?? capabilityError, enabled}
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
        data: query.error ? null : (query.data?.data ?? null),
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
    const userId = useSessionStore((state) => state.user?.id)
    const [displayType1, setDisplayType1] = useState<DisplayType>('none')
    const [displayType2, setDisplayType2] = useState<DisplayType>('none')
    const source: GraphRequestSource = {entry: selectedEntry, assembly: selectedAssembly}
    const slot1 = useGraphSlot(
        1,
        createGraphInput(displayType1, source, uid, unitId),
        capabilities,
        onLogEntry,
        userId,
    )
    const slot2 = useGraphSlot(
        2,
        createGraphInput(displayType2, source, uid, unitId),
        capabilities,
        onLogEntry,
        userId,
    )
    const req1 = toRequestState(slot1)
    const req2 = toRequestState(slot2)
    const hasSource =
        selectedEntry !== null && selectedEntry.uid === uid && Number.isSafeInteger(uid) && uid > 0
    const emptyGraph = mapGraphResponse(initialRequestState)
    const graph1 = hasSource && displayType1 !== 'none' ? mapGraphResponse(req1) : emptyGraph
    const graph2 = hasSource && displayType2 !== 'none' ? mapGraphResponse(req2) : emptyGraph
    const error1 = req1.error ?? graph1.error ?? capabilities.error
    const error2 = req2.error ?? graph2.error ?? capabilities.error
    const requestError = error1 ?? error2
    const stateInfo = requestError
        ? {...initialStateInfo, status: 'ERROR', displayReason: requestError.message}
        : selectStateInfo(req1, req2)
    const capabilitiesPending = !capabilities.loaded && !capabilities.error
    const pending1 =
        hasSource &&
        displayType1 !== 'none' &&
        !req1.error &&
        !graph1.error &&
        (capabilitiesPending || req1.isPending)
    const pending2 =
        hasSource &&
        displayType2 !== 'none' &&
        !req2.error &&
        !graph2.error &&
        (capabilitiesPending || req2.isPending)

    function changeDisplayType(slot: GraphSlot, value: DisplayType) {
        if (slot === 1) setDisplayType1(value)
        else setDisplayType2(value)
    }

    async function refreshGraphs(): Promise<void> {
        await Promise.all([
            slot1.enabled ? slot1.query.refetch() : Promise.resolve(),
            slot2.enabled ? slot2.query.refetch() : Promise.resolve(),
        ])
    }

    return {
        displayType1,
        displayType2,
        changeDisplayType,
        refreshGraphs,
        isPending: pending1 || pending2,
        pending1,
        pending2,
        error1,
        error2,
        stateInfo,
        graph1,
        graph2,
    }
}
