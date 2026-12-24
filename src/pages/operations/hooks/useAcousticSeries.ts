import {useMutation} from '@tanstack/react-query'

import {
    getAcousticSeries,
    type GetAcousticSeriesParams,
    type GetAcousticSeriesResponse,
} from '@/pages/operations/api/acoustic-series-repository'

/** Mutation для получения сырых акустических рядов (getAcousticSeries view:"full"). */
export function useAcousticSeries() {
    return useMutation<GetAcousticSeriesResponse, Error, GetAcousticSeriesParams>({
        mutationFn: (params) => getAcousticSeries(params),
    })
}
