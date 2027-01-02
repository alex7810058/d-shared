import {useQuery} from '@tanstack/react-query'

import {useSessionStore} from '@/entities/session'

import {getCapabilities} from '../api/capabilities-repository'
import {operationsQueryKeys} from '../api/operations-query-keys'
import type {GraphCapabilities} from '../model/calculations-graph'

const REQUIRED_REVISIONS = {
    fullSeries: 'SP08E2',
    inlineRun: 'SP08F9B',
    cacheLifecycle: 'SP08F11A',
    visualizationSpectrum: 'SP08F11C',
    visualizationFullSpectrum: 'SP08F11D',
    assemblyDisplay: 'SP08F11E',
    assemblyDisplayExtended: 'SP08F11F',
} as const

export interface CapabilityFlags extends GraphCapabilities {
    error: Error | null
}

/** Проверяет capabilities и возвращает матрицу доступных действий (F12). */
export function useCapabilities() {
    const userId = useSessionStore((state) => state.user?.id)
    const query = useQuery({
        queryKey: operationsQueryKeys.capabilities(userId),
        queryFn: () => getCapabilities(),
        staleTime: Infinity,
        retry: 1,
    })

    const caps = query.data
    const loaded = query.isSuccess && caps !== undefined
    const rawSeriesEnabled =
        loaded && caps?.acoustics?.fullSeries?.revision === REQUIRED_REVISIONS.fullSeries
    const inlineRunRev = caps?.dspExecution?.inlineRun?.revision
    const cacheLifecycleRev = caps?.dspExecution?.cacheLifecycle?.revision
    const dspInlineEnabled =
        loaded &&
        inlineRunRev === REQUIRED_REVISIONS.inlineRun &&
        cacheLifecycleRev === REQUIRED_REVISIONS.cacheLifecycle
    const vizContractVersion = caps?.dspExecution?.visualization?.contractVersion
    const vizKinds = caps?.dspExecution?.visualization?.kinds ?? []
    const vizBaseEnabled = loaded && vizContractVersion === 1 && vizKinds.length > 0
    const hasKind = (kind: string) => loaded && vizKinds.includes(kind)
    const vizSpectrumRev = caps?.dspExecution?.visualization?.spectrum?.revision
    const assemblyDisplayRev = caps?.dspExecution?.assemblyDisplay?.revision
    const assemblyDisplayExtRev = caps?.dspExecution?.assemblyDisplayExtended?.revision

    return {
        rawSeriesEnabled,
        dspInlineEnabled,
        phaseVisualizationEnabled: vizBaseEnabled && hasKind('phase'),
        phaseDiffVisualizationEnabled: vizBaseEnabled && hasKind('phaseDifference'),
        autocorrelationEnabled: vizBaseEnabled && hasKind('autocorrelation'),
        densityEnabled: vizBaseEnabled && hasKind('density'),
        spectrumVisualizationEnabled:
            loaded &&
            vizBaseEnabled &&
            hasKind('spectrum') &&
            vizSpectrumRev === REQUIRED_REVISIONS.visualizationSpectrum,
        assemblyDisplayEnabled: loaded && assemblyDisplayRev === REQUIRED_REVISIONS.assemblyDisplay,
        assemblyDisplayExtendedEnabled:
            loaded && assemblyDisplayExtRev === REQUIRED_REVISIONS.assemblyDisplayExtended,
        loaded,
        error: query.error,
        isPending: query.isPending,
        refetch: () => query.refetch(),
    }
}
