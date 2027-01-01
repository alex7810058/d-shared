import {useQuery, useQueryClient} from '@tanstack/react-query'

import {
    getAnalyzerSelectionRegistry,
    analyzerSelectionQueryKey,
    useActiveAnalyzer,
} from '@/features/active-analyzer'
import {queryKeys} from '@/shared/api'

import {creationRepository} from '../api/creation-repository'
import {getCreationAggregate} from '../api/creation-source-repository'
import {routesRepository} from '../api/routes-repository'
import type {RouteOption} from '../model/types'
import {deriveLegacyCreationContext} from '../utils/legacy-creation'
import {creationCapabilitiesReason} from '../utils/legacy-creation-capabilities'
import {analyzerRouteFamily} from '../utils/route-legacy-actions'

/** Получает подтверждённые источники создания и перечитывает их перед действием. */
export function useRouteCreationSources(uid: number, types: RouteOption[], typeId?: number) {
    const [selected] = useActiveAnalyzer()
    const client = useQueryClient()
    const registry = useQuery({
        queryKey: analyzerSelectionQueryKey(selected),
        queryFn: () => getAnalyzerSelectionRegistry(selected),
        retry: false,
    })
    const analyzer = registry.data?.find((row) => row.id === selected?.id)
    const family = analyzerRouteFamily(analyzer?.family ?? analyzer?.deviceType ?? analyzer?.model)
    const requiresModel = family === 'STD500' || family === 'STD3300'
    const models = useQuery({
        queryKey: queryKeys.routesEditor.models,
        queryFn: () => creationRepository.getModels(),
        enabled: requiresModel,
        retry: false,
    })
    const aggregate = useQuery({
        queryKey: queryKeys.routesEditor.creationAggregate(uid),
        queryFn: () => getCreationAggregate(uid),
        enabled: !!selected,
        retry: false,
    })
    const routes = useQuery({
        queryKey: queryKeys.routesEditor.list(uid, false),
        queryFn: () => routesRepository.getRoutes(uid),
        retry: false,
    })
    const capabilities = useQuery({
        queryKey: queryKeys.routesEditor.std500Capabilities,
        queryFn: () => routesRepository.getCapabilities(),
        enabled: family === 'STD500',
        retry: false,
    })
    const synthesis = useQuery({
        queryKey: queryKeys.routesEditor.synthesis('STD3300'),
        queryFn: () => creationRepository.getStd3300Capabilities(),
        enabled: family === 'STD3300',
        retry: false,
    })
    const decision =
        aggregate.data && registry.isSuccess && !registry.isFetching
            ? deriveLegacyCreationContext({
                  uid,
                  aggregate: aggregate.data,
                  analyzer: analyzer ?? null,
                  models: models.data ?? [],
                  types,
                  typeId,
              })
            : {context: null, reason: '', code: null}
    const existing = routes.data?.filter((route) => route.routeTypeId === typeId) ?? []
    const loading =
        !!selected &&
        (registry.isPending ||
            registry.isFetching ||
            (requiresModel && models.isPending) ||
            aggregate.isPending ||
            routes.isPending ||
            (decision.context?.family === 'STD500' && capabilities.isPending) ||
            (decision.context?.family === 'STD3300' && synthesis.isPending))
    const failed =
        registry.isError ||
        (requiresModel && models.isError) ||
        aggregate.isError ||
        routes.isError ||
        (decision.context?.family === 'STD500' && capabilities.isError) ||
        (decision.context?.family === 'STD3300' && synthesis.isError)
    const reason = !selected
        ? 'Выберите анализатор в разделе «Приём данных».'
        : registry.isError
          ? 'Не удалось проверить выбранный прибор по реестру.'
          : registry.isSuccess && !registry.isFetching && !analyzer
            ? 'Выбранный прибор отсутствует в реестре. Выберите анализатор повторно.'
            : requiresModel && models.isError
              ? 'Не удалось загрузить справочник моделей приборов.'
              : aggregate.isError
                ? `Не удалось получить конфигурацию агрегата. ${aggregate.error.message}`
                : routes.isError
                  ? 'Не удалось проверить сохранённые маршруты агрегата.'
                  : loading
                    ? 'Загрузка данных для создания маршрута…'
                    : decision.reason ||
                      (capabilities.isError && decision.context?.family === 'STD500'
                          ? 'Не удалось проверить возможности создания СТД-500.'
                          : creationCapabilitiesReason(decision.context, capabilities.data)) ||
                      (decision.context?.family === 'STD3300' && synthesis.data !== true
                          ? 'Создание маршрута СТД-3300 пока недоступно.'
                          : '')
    async function refresh(isCurrent: () => boolean) {
        const [
            devices,
            freshModels,
            freshAggregate,
            freshTypes,
            freshRoutes,
            freshCapabilities,
            freshSynthesis,
        ] = await Promise.all([
            getAnalyzerSelectionRegistry(selected),
            requiresModel ? creationRepository.getModels() : undefined,
            getCreationAggregate(uid),
            routesRepository.getTypes(),
            routesRepository.getRoutes(uid),
            family === 'STD500' ? routesRepository.getCapabilities() : undefined,
            family === 'STD3300' ? creationRepository.getStd3300Capabilities() : undefined,
        ])
        if (!isCurrent()) return
        client.setQueryData(analyzerSelectionQueryKey(selected), devices)
        if (freshModels) client.setQueryData(queryKeys.routesEditor.models, freshModels)
        client.setQueryData(queryKeys.routesEditor.creationAggregate(uid), freshAggregate)
        client.setQueryData(queryKeys.routesEditor.types, freshTypes)
        client.setQueryData(queryKeys.routesEditor.list(uid, false), freshRoutes)
        if (freshCapabilities)
            client.setQueryData(queryKeys.routesEditor.std500Capabilities, freshCapabilities)
        if (freshSynthesis !== undefined)
            client.setQueryData(queryKeys.routesEditor.synthesis('STD3300'), freshSynthesis)
        return {
            decision: deriveLegacyCreationContext({
                uid,
                aggregate: freshAggregate,
                analyzer: devices.find((row) => row.id === selected?.id) ?? null,
                models: freshModels ?? [],
                types: freshTypes,
                typeId,
            }),
            existing: freshRoutes.filter((route) => route.routeTypeId === typeId),
            existingIds: freshRoutes.map((route) => route.id),
            capabilities: freshCapabilities,
            synthesisSupported: freshSynthesis,
        }
    }
    return {
        selected,
        analyzer,
        aggregate: aggregate.data,
        decision,
        existing,
        capabilities: capabilities.data,
        synthesisSupported: synthesis.data,
        loading,
        failed,
        reason,
        refresh,
        reload: () =>
            Promise.all([
                registry.refetch(),
                ...(requiresModel ? [models.refetch()] : []),
                aggregate.refetch(),
                routes.refetch(),
                ...(family === 'STD500' ? [capabilities.refetch()] : []),
                ...(family === 'STD3300' ? [synthesis.refetch()] : []),
            ]),
    }
}
