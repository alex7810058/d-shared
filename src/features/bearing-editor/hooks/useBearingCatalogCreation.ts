import {useMutation, useQueryClient, type QueryClient} from '@tanstack/react-query'

import type {CatalogCategory} from '@/entities/catalog'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {bearingRepository} from '../api/bearing-repository'

const categoriesKey = queryKeys.catalogs.categories()
const confirmedCategoriesKey = queryKeys.catalogs.confirmedBearingCategories

function updateCachedCategory(
    client: QueryClient,
    id: number,
    changes: Partial<Pick<CatalogCategory, 'name' | 'deleted_at'>>,
) {
    for (const queryKey of [categoriesKey, confirmedCategoriesKey]) {
        client.setQueryData<CatalogCategory[]>(queryKey, (categories) =>
            categories?.some((category) => category.id === id)
                ? categories.map((category) =>
                      category.id === id ? {...category, ...changes} : category,
                  )
                : undefined,
        )
    }
}

/** Создаёт категорию подшипников и сохраняет подтверждённую запись при сбое перечитывания. */
export function useBearingCatalogCreation() {
    const client = useQueryClient()
    return useMutation({
        mutationKey: queryKeys.catalogs.createBearingFolder,
        mutationFn: bearingRepository.createFolder,
        retry: false,
        onMutate: () => useSessionStore.getState().sessionId,
        onSuccess: async ({category}, _input, sessionId) => {
            if (useSessionStore.getState().sessionId !== sessionId) return
            await client.invalidateQueries({queryKey: categoriesKey})
            if (useSessionStore.getState().sessionId !== sessionId) return
            const loaded = client.getQueryData<CatalogCategory[]>(categoriesKey)
            if (loaded?.some(({id}) => id === category.id)) return
            client.setQueryData<CatalogCategory[]>(confirmedCategoriesKey, (categories) =>
                categories?.some(({id}) => id === category.id)
                    ? undefined
                    : [...(categories ?? []), category],
            )
        },
    })
}

/** Переименовывает фирму и обновляет её название в дереве. */
export function useRenameBearingFirm() {
    const client = useQueryClient()
    return useMutation({
        mutationKey: queryKeys.catalogs.renameBearingFirm,
        mutationFn: bearingRepository.renameFirm,
        retry: false,
        onSuccess: (name, {id}) => {
            updateCachedCategory(client, id, {name})
        },
    })
}

/** Помечает удалённой выбранную категорию подшипников. */
export function useRemoveBearingFolder() {
    const client = useQueryClient()
    return useMutation({
        mutationKey: queryKeys.catalogs.removeBearingFolder,
        mutationFn: bearingRepository.removeFolder,
        retry: false,
        onSuccess: (deletedAt, id) => {
            updateCachedCategory(client, id, {deleted_at: deletedAt})
        },
    })
}
