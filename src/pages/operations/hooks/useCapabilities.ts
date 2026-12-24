import {useQuery} from '@tanstack/react-query'

import {getCapabilities} from '@/pages/operations/api/capabilities-repository'
import {operationsQueryKeys} from '@/pages/operations/api/operations-query-keys'

const REQUIRED_REVISIONS = {
    fullSeries: 'SP08E2',
    inlineRun: 'SP08F9B',
    cacheLifecycle: 'SP08F11A',
} as const

export interface CapabilityFlags {
    /** Разрешён getAcousticSeries view:"full" (сырые графики signal/spectrum). */
    rawSeriesEnabled: boolean
    /** Разрешён runDspAssembly (inline preview). */
    dspInlineEnabled: boolean
    /** Разрешён getDspVisualization kind:"phase". */
    phaseVisualizationEnabled: boolean
    /** capabilities загружены и валидны. */
    loaded: boolean
}

/**
 * Проверяет capabilities и возвращает матрицу доступных действий.
 * Несовпадение revision отключает соответствующее действие
 * (клиентская политика совместимости, не серверное поле).
 */
export function useCapabilities(): CapabilityFlags & {
    isPending: boolean
    isError: boolean
    refetch: () => void
} {
    const query = useQuery({
        queryKey: operationsQueryKeys.capabilities,
        queryFn: () => getCapabilities(),
        staleTime: Infinity,
    })

    const caps = query.data

    const rawSeriesEnabled =
        caps?.acoustics?.fullSeries?.revision === REQUIRED_REVISIONS.fullSeries

    const inlineRunRev = caps?.dspExecution?.inlineRun?.revision
    const cacheLifecycleRev = caps?.dspExecution?.cacheLifecycle?.revision
    const dspInlineEnabled =
        inlineRunRev === REQUIRED_REVISIONS.inlineRun &&
        cacheLifecycleRev === REQUIRED_REVISIONS.cacheLifecycle

    const vizContractVersion = caps?.dspExecution?.visualization?.contractVersion
    const vizKinds = caps?.dspExecution?.visualization?.kinds ?? []
    const phaseVisualizationEnabled =
        vizContractVersion === 1 && vizKinds.includes('phase')

    return {
        rawSeriesEnabled,
        dspInlineEnabled,
        phaseVisualizationEnabled,
        loaded: query.isSuccess,
        isPending: query.isPending,
        isError: query.isError,
        refetch: () => void query.refetch(),
    }
}
