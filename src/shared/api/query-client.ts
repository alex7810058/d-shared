import {QueryClient} from '@tanstack/react-query'

import {queryKeys} from './query-keys'

export const queryClient = new QueryClient({defaultOptions: {queries: {staleTime: 60_000}}})

for (const key of [
    queryKeys.home.displayedDiagnosisRoot,
    queryKeys.catalogs.list,
    queryKeys.catalogs.categories(),
    queryKeys.catalogs.confirmedBearingCategories,
    queryKeys.routesEditor.routeFunctionRecoveryRoot,
    queryKeys.routesEditor.std3300Clipboard,
]) {
    queryClient.setQueryDefaults(key, {staleTime: Infinity, gcTime: Infinity})
}
