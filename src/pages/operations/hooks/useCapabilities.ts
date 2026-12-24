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
    /** Разрешён getDspVisualization kind:"phaseDifference". */
    phaseDiffVisualizationEnabled: boolean
    /** Разрешён getDspVisualization kind:"autocorrelation". */
    autocorrelationEnabled: boolean
    /** Разрешён getDspVisualization kind:"density". */
    densityEnabled: boolean
    /** capabilities загружены и валидны. */
    loaded: boolean
    /** Ошибка загрузки capabilities (если есть). */
    error: Error | null
}

/**
 * Проверяет capabilities и возвращает матрицу доступных действий.
 * Если capabilities не загрузились — по умолчанию все действия разрешены
 * (dev-режим). В проде следует показывать причину disabled.
 */
export function useCapabilities(): CapabilityFlags & {
    isPending: boolean
    refetch: () => void
} {
    const query = useQuery({
        queryKey: operationsQueryKeys.capabilities,
        queryFn: () => getCapabilities(),
        staleTime: Infinity,
        retry: 1,
    })

    const caps = query.data
    const loadFailed = query.isError

    // Если capabilities не загрузились — dev fallback: разрешаем всё
    const rawSeriesEnabled = loadFailed
        ? true
        : caps?.acoustics?.fullSeries?.revision === REQUIRED_REVISIONS.fullSeries

    const inlineRunRev = caps?.dspExecution?.inlineRun?.revision
    const cacheLifecycleRev = caps?.dspExecution?.cacheLifecycle?.revision
    const dspInlineEnabled = loadFailed
        ? true
        : inlineRunRev === REQUIRED_REVISIONS.inlineRun &&
          cacheLifecycleRev === REQUIRED_REVISIONS.cacheLifecycle

    const vizContractVersion = caps?.dspExecution?.visualization?.contractVersion
    const vizKinds = caps?.dspExecution?.visualization?.kinds ?? []
    const vizBaseEnabled =
        loadFailed || (vizContractVersion === 1 && vizKinds.length > 0)

    const hasKind = (kind: string) => loadFailed || vizKinds.includes(kind)

    return {
        rawSeriesEnabled,
        dspInlineEnabled,
        phaseVisualizationEnabled: vizBaseEnabled && hasKind('phase'),
        phaseDiffVisualizationEnabled: vizBaseEnabled && hasKind('phaseDifference'),
        autocorrelationEnabled: vizBaseEnabled && hasKind('autocorrelation'),
        densityEnabled: vizBaseEnabled && hasKind('density'),
        loaded: query.isSuccess,
        error: query.error,
        isPending: query.isPending,
        refetch: () => void query.refetch(),
    }
}
