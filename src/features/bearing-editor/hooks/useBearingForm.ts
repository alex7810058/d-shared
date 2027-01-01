import {CancelledError, useIsFetching, useMutation, useQueryClient} from '@tanstack/react-query'
import {useCallback, useEffect, useRef} from 'react'
import {toast} from 'sonner'

import type {CatalogItem, CatalogItemBase} from '@/entities/catalog'
import {useSessionStore} from '@/entities/session'
import {getNatsErrorMessage, queryKeys} from '@/shared/api'

import {bearingRepository} from '../api/bearing-repository'
import type {BearingDto} from '../model/types'

/** Сохраняет вид фирмы и сразу добавляет его в общий список записей подшипников. */
export function useCreateBearingType() {
    const qc = useQueryClient()

    return useMutation({
        mutationKey: queryKeys.catalogs.createBearingType,
        mutationFn: bearingRepository.createType,
        retry: false,
        onMutate: () => useSessionStore.getState().sessionId,
        onSuccess: async (saved, _input, sessionId) => {
            if (useSessionStore.getState().sessionId !== sessionId) return
            const key = queryKeys.catalogs.itemBases(saved.catalog_id)
            await qc.cancelQueries({queryKey: key})
            if (useSessionStore.getState().sessionId !== sessionId) return
            qc.setQueryData<CatalogItemBase[]>(key, (items) =>
                items?.some((item) => item.id === saved.id) ? items : [...(items ?? []), saved],
            )
        },
    })
}

/** Сохраняет карточки и обновляет список после отмены конфликтующих правок. */
export function useBearingForm(selectedCatalogId: number | null = null) {
    const qc = useQueryClient()
    // Новая форма при возврате к карточке тоже должна дождаться свежей версии.
    const refreshing =
        useIsFetching({queryKey: queryKeys.catalogs.itemBases(selectedCatalogId)}) > 0

    const create = useMutation({
        mutationKey: queryKeys.catalogs.createBearing,
        mutationFn: (dto: BearingDto) => bearingRepository.create(dto),
        retry: false,
        onSuccess: async ({item}, dto) => {
            const key = queryKeys.catalogs.itemBases(dto.catalog_id)
            await Promise.all([
                qc.invalidateQueries({queryKey: key}),
                qc.invalidateQueries({
                    queryKey: queryKeys.catalogs.itemLists,
                    predicate: ({queryKey}) => {
                        const ids = queryKey.at(-1)
                        return Array.isArray(ids) && ids.includes(dto.catalog_id)
                    },
                }),
            ])
            if (!item) return
            const appended = qc.setQueryData<CatalogItemBase[]>(key, (items) =>
                !items || items.some(({id}) => id === item.id) ? undefined : [...items, item],
            )
            if (appended) await qc.invalidateQueries({queryKey: key, refetchType: 'none'})
        },
    })

    const createType = useCreateBearingType()

    const sessionId = useSessionStore((state) => state.sessionId)
    // Загрузка списка сбрасывает поля формы. Оставляем черновик и исходную версию до отмены или ухода.
    const staleCatalog = useRef<number | null>(null)
    const mounted = useRef(false)
    const refreshAfterConflict = useCallback(async () => {
        const catalogId = staleCatalog.current
        staleCatalog.current = null
        if (catalogId === null || useSessionStore.getState().sessionId !== sessionId) return
        try {
            await qc.invalidateQueries(
                {queryKey: queryKeys.catalogs.itemBases(catalogId)},
                {throwOnError: true},
            )
        } catch (error) {
            if (
                useSessionStore.getState().sessionId !== sessionId ||
                error instanceof CancelledError
            )
                return
            toast.error('Не удалось обновить справочник подшипников', {
                description: getNatsErrorMessage(error),
            })
        }
    }, [qc, sessionId])
    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
            void refreshAfterConflict()
        }
    }, [refreshAfterConflict])

    const update = useMutation({
        mutationFn: ({original, dto}: {original: CatalogItemBase; dto: BearingDto}) =>
            bearingRepository.update(original, dto, sessionId),
        retry: false,
        mutationKey: queryKeys.catalogs.updateBearing,
        onMutate: () => sessionId,
        onError: (error, {original}, startedSessionId) => {
            if (useSessionStore.getState().sessionId !== startedSessionId) return
            if (!(error instanceof Error) || !error.message.includes('CATALOG_ITEM_STALE')) return
            staleCatalog.current = original.catalog_id
            if (!mounted.current) void refreshAfterConflict()
        },
        onSuccess: (saved, _input, startedSessionId) => {
            if (useSessionStore.getState().sessionId !== startedSessionId) return
            staleCatalog.current = null
            qc.setQueryData<CatalogItemBase[]>(
                queryKeys.catalogs.itemBases(saved.catalog_id),
                (items) => items?.map((item) => (item.id === saved.id ? saved : item)),
            )
            const patchItems = (items: CatalogItem[] | undefined) => {
                const index = items?.findIndex(
                    (item) => item.id === saved.id && item.catalog_id === saved.catalog_id,
                )
                if (!items || index === undefined || index < 0) return undefined
                return items.map((item, position) =>
                    position === index
                        ? {
                              ...item,
                              name: saved.name,
                              parent_id: saved.parent_id,
                              details: saved.details,
                          }
                        : item,
                )
            }
            qc.setQueriesData<CatalogItem[]>({queryKey: queryKeys.catalogs.itemLists}, patchItems)
        },
    })

    const remove = useMutation({
        mutationKey: queryKeys.catalogs.removeBearing,
        mutationFn: ({id}: {id: number; catalogId: number}) => bearingRepository.softDelete(id),
        retry: false,
        onSuccess: (deletedAt, {id, catalogId}) => {
            const markDeleted = <T extends CatalogItemBase>(items: T[] | undefined) =>
                items?.some((item) => item.id === id && item.catalog_id === catalogId)
                    ? items.map((item) =>
                          item.id === id && item.catalog_id === catalogId
                              ? {...item, deleted_at: deletedAt}
                              : item,
                      )
                    : undefined
            qc.setQueryData<CatalogItemBase[]>(queryKeys.catalogs.itemBases(catalogId), markDeleted)
            qc.setQueriesData<CatalogItem[]>({queryKey: queryKeys.catalogs.itemLists}, markDeleted)
        },
    })

    return {create, createType, update, remove, refreshAfterConflict, refreshing}
}
