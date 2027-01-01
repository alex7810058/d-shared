import {useQuery} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {previewEtalonFulcrumRemoval, previewShaftRemoval, shaftRemoval} from '../api/shaft-removal'
import type {AggregateEditorState} from './useAggregateEditor'

/** Проверяет сохранённые зависимости в открытом диалоге. Новые элементы существуют только в черновике. */
export function useRemovalPreview(
    {original, standardRevision}: AggregateEditorState,
    collection: 'blocks' | 'shafts' | 'fulcrums',
    id: string,
    next: AggregateDraft,
) {
    const saved = original[collection].some((row) => row.id === id)
    const removal = saved ? shaftRemoval(original, next) : undefined
    const request =
        standardRevision !== undefined && !removal?.fulcrumIds.length ? undefined : removal
    const points = request?.fulcrumIds ?? []
    const {data, isError, isFetching} = useQuery({
        queryKey:
            standardRevision === undefined
                ? queryKeys.database.previewShaftRemoval(
                      original.id,
                      request?.shaftIds ?? [],
                      points,
                      request?.blockIds,
                  )
                : queryKeys.database.previewEtalonFulcrumRemoval(
                      original.id,
                      standardRevision,
                      points,
                  ),
        enabled: !!request,
        queryFn: async () => {
            if (!request) throw Error('Нет сохранённых элементов для проверки.')
            if (standardRevision !== undefined) {
                const {dependencies} = await previewEtalonFulcrumRemoval(
                    original.id,
                    standardRevision,
                    points,
                )
                return {...dependencies, history: 'История рабочей машины не меняется.'}
            }
            const {dependencies} = await previewShaftRemoval(request)
            const {measureRouteItems, diagnosisRouteItems, ...archive} = dependencies
            const counts = Object.values(archive)
            const history = counts.includes(null)
                ? 'Связи с историей проверены не полностью.'
                : !counts.some(Boolean)
                  ? 'Связей с историей не найдено.'
                  : 'Измерения и диагнозы останутся в архиве.'
            return {measureRouteItems, diagnosisRouteItems, history}
        },
        retry: false,
        staleTime: 0,
        gcTime: 0,
    })
    return {
        checking: !!request && isFetching,
        info: request && !isFetching && !isError ? data : undefined,
        unavailable: !!request && !isFetching && (isError || !data),
    }
}
