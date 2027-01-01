import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {toast} from 'sonner'

import {
    referenceDefectError,
    referenceDefectRepository as repository,
    type CatalogItem,
    type ReferenceDefectCreate,
} from '@/entities/catalog'
import type {useCatalogReferenceDefect} from '@/features/catalog-tree'
import {queryKeys} from '@/shared/api'

import {singleDefect} from '../utils/utils'
import {refreshDefectGraph} from './refreshDefectGraph'

export type CardQuery = ReturnType<typeof useCatalogReferenceDefect>

const graph = {
    queryKey: queryKeys.catalogs.referenceDefects,
    queryFn: repository.graphSha,
    staleTime: 0,
    retry: false,
}

/** Создаёт и удаляет состояние вместе с правилом, без автоматического повтора записи. */
export function useDefectLifecycle(
    card: CardQuery,
    onCreated: (id: number) => void,
    onDeleted: () => void,
) {
    const client = useQueryClient()
    const [creating, setCreating] = useState(false)
    const capabilities = useQuery({
        queryKey: queryKeys.catalogs.referenceDefectLifecycle,
        queryFn: repository.capabilities,
        retry: false,
        staleTime: 0,
    })
    const flags = capabilities.isError ? undefined : capabilities.data
    const binding = card.isError ? undefined : singleDefect(card.data)
    async function refresh() {
        await refreshDefectGraph(client)
        try {
            await client.fetchQuery(graph)
        } catch (error) {
            toast.warning(referenceDefectError(error))
        }
    }
    function notify(refreshFailed: boolean) {
        if (refreshFailed)
            toast.warning('Изменение сохранено, но не удалось уведомить сервер расчёта.')
    }
    const create = useMutation({
        mutationKey: queryKeys.catalogs.createReferenceDefect,
        retry: false,
        mutationFn: async (values: Omit<ReferenceDefectCreate, 'expectedSemanticSha256'>) => {
            const expectedSemanticSha256 = await client.fetchQuery(graph)
            try {
                return await repository.create({...values, expectedSemanticSha256})
            } finally {
                // После отправки запись могла пройти даже при потере ответа.
                await refresh()
            }
        },
        onError: (error) => {
            toast.error(referenceDefectError(error))
        },
        onSuccess: (result) => notify(result.refreshFailed),
    })
    const remove = useMutation({
        mutationKey: queryKeys.catalogs.deleteReferenceDefect,
        retry: false,
        mutationFn: async (expected: NonNullable<typeof binding>) => {
            const fresh = singleDefect((await card.refetch({throwOnError: true})).data)
            if (
                !fresh ||
                fresh.catalogItemId !== expected.catalogItemId ||
                fresh.sourceId !== expected.sourceId ||
                fresh.expectedSemanticSha256 !== expected.expectedSemanticSha256
            )
                throw new Error('Состояние изменилось. Проверьте карточку перед удалением.')
            return repository.remove(fresh)
        },
        onError: (error) => {
            toast.error(referenceDefectError(error))
        },
        onSuccess: (result) => {
            // Неактивные списки при инвалидации перечитаются только после открытия.
            client.setQueriesData<CatalogItem[]>(
                {queryKey: queryKeys.catalogs.itemLists},
                (rows) =>
                    rows?.some((item) => item.id === result.catalogItemId)
                        ? rows.filter((item) => item.id !== result.catalogItemId)
                        : undefined,
            )
            client.removeQueries({
                queryKey: queryKeys.catalogs.referenceDefectCardRules(result.catalogItemId),
            })
            notify(result.refreshFailed)
        },
        onSettled: refresh,
    })
    const pending = create.isPending || remove.isPending
    return {
        flags,
        creating,
        setCreating,
        pending,
        canRemove: Boolean(binding && flags?.canDelete && !card.isFetching && !pending),
        remove: () => {
            if (binding) remove.mutate(binding, {onSuccess: onDeleted})
        },
        create: (values: Omit<ReferenceDefectCreate, 'expectedSemanticSha256'>) => {
            if (flags?.canCreate && !pending)
                create.mutate(values, {
                    onSuccess: (result) => {
                        setCreating(false)
                        onCreated(result.catalogItemId)
                    },
                })
        },
    }
}
