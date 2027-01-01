import type {QueryClient} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

/** Обновляет справочники и рабочие данные, которые зависят от версии графа. */
export async function refreshDefectGraph(client: QueryClient) {
    await Promise.all(
        [
            queryKeys.catalogs.all,
            queryKeys.database.aggregates,
            queryKeys.equipment.units,
            queryKeys.home.stateGraph,
            queryKeys.home.concreteConfigurations,
        ].map((queryKey) => client.invalidateQueries({queryKey})),
    )
}
