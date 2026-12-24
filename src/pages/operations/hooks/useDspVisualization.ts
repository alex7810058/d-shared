import {useMutation} from '@tanstack/react-query'

import {
    getDspVisualization,
    type GetDspVisualizationParams,
    type GetDspVisualizationResponse,
} from '@/pages/operations/api/dsp-visualization-repository'

/** Mutation для special visualization (getDspVisualization kind:"phase"). */
export function useDspVisualization() {
    return useMutation<GetDspVisualizationResponse, Error, GetDspVisualizationParams>({
        mutationFn: (params) => getDspVisualization(params),
    })
}
