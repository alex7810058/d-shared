import {useQuery} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

import {catalogsRepository, useElementCatalog} from '@/features/catalog-tree'
import {queryKeys} from '@/shared/api'

import {processorChoicesQuery} from '../api/processor-choices'
import {processorChoices, type ProcessorChoice} from '../utils/processor-choices'

type ProcessorFilters = {
    type?: string
    category?: string
    showAll?: boolean
}
let lastAddFilters: ProcessorFilters = {}

/** Сохраняет фильтр и порядок щелчков, отделяя выбранные пары карточка/правило от новых данных. */
export function useProcessorChoices(
    mode: 'add' | 'replace',
    selectedId?: number,
    sourceId?: number,
) {
    const catalog = useElementCatalog('diag_state')
    const categories = useQuery({
        queryKey: queryKeys.catalogs.categories(),
        queryFn: catalogsRepository.getCategories,
    })
    const graph = useQuery({...processorChoicesQuery, staleTime: 0})
    const remember = mode === 'add' && selectedId === undefined && sourceId === undefined
    const [filters, setFilters] = useState<ProcessorFilters>(() => (remember ? lastAddFilters : {}))
    const [selection, setSelection] = useState<ProcessorChoice[]>()
    const changeFilters = (change: ProcessorFilters) => {
        const next = {...filters, ...change}
        setFilters(next)
        if (remember) lastAddFilters = next
    }
    const options = graph.data
        ? processorChoices(graph.data, catalog.items, catalog.catalogs, categories.data ?? [])
        : []
    const initial = options.find(
        (row) => row.catalogItemId === selectedId && row.sourceId === sourceId && row.available,
    )
    const choices = selection ?? (initial ? [initial] : [])
    const defaultFilter =
        initial ??
        (selectedId ? options.find((row) => row.catalogItemId === selectedId) : undefined)
    const byKey = new Map(options.map((row) => [row.key, row]))
    const stale = choices.filter((row) => {
        const current = byKey.get(row.key)
        return !current?.available || current.version !== row.version
    })
    const unavailable = stale.length > 0
    useEffect(() => {
        if (unavailable)
            toast.warning(
                'Справочник изменился. Снимите отметки с устаревших правил и проверьте выбор.',
            )
    }, [unavailable])
    const selected = new Set(choices.map((row) => row.key))
    const type = filters.type ?? (defaultFilter?.additional ? 'additional' : 'main')
    const showAll = filters.showAll ?? !defaultFilter?.categoryId
    const category = filters.category ?? String(defaultFilter?.categoryId ?? '')
    const ids = new Set(
        catalog.catalogs
            .filter(
                (c) =>
                    c.type === 'diag_state' &&
                    c.cid?.endsWith(type === 'main' ? '_DS_MAIN' : '_DS_EXTRA'),
            )
            .map((c) => c.id),
    )
    const cats = (categories.data ?? [])
        .filter((c) => ids.has(c.catalog_id) && !c.deleted_at)
        .sort((a, b) => a.order_index - b.order_index)
    const orderedCats = cats
        .filter((c) => !c.parent_id)
        .flatMap((parent) => [parent, ...cats.filter((c) => c.parent_id === parent.id)])
    const categoryIds = new Set(
        cats
            .filter((c) => String(c.id) === category || String(c.parent_id) === category)
            .map((c) => c.id),
    )
    const obsolete = new Set(stale.map((row) => row.key))
    const rows = [
        ...stale.map((row) => ({...row, label: row.label + ' · устарело', available: false})),
        ...options.filter(
            (row) =>
                !obsolete.has(row.key) &&
                row.additional === (type === 'additional') &&
                (showAll || (!!category && categoryIds.has(row.categoryId ?? -1))),
        ),
    ]
    const available = rows.filter((row) => row.available)
    const all = available.length > 0 && available.every((row) => selected.has(row.key))
    const loading = catalog.loading || categories.isPending || graph.isPending
    const error = catalog.error || categories.isError || graph.isError
    return {
        catalog,
        category,
        changeFilters,
        type,
        showAll,
        orderedCats,
        rows,
        choices,
        selected,
        all,
        loading,
        error,
        canApply:
            !!choices.length &&
            !unavailable &&
            !error &&
            !loading &&
            !graph.isFetching &&
            !categories.isFetching,
        retry: () => {
            catalog.retry()
            void categories.refetch()
            void graph.refetch()
        },
        setType: (value: string) => {
            changeFilters({type: value, category: ''})
            setSelection([])
        },
        toggle: (row: ProcessorChoice, checked: boolean) =>
            setSelection(
                checked
                    ? mode === 'replace'
                        ? [row]
                        : [...choices, row]
                    : choices.filter((item) => item.key !== row.key),
            ),
        selectAll: (checked: boolean) =>
            setSelection(
                checked
                    ? [...choices, ...available.filter((row) => !selected.has(row.key))]
                    : choices.filter((row) => !available.some((item) => item.key === row.key)),
            ),
    }
}
