import {useEffectEvent, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {useLocation, useNavigationType} from 'react-router'

import {bearingKindFromDetails, type BearingKind} from '@/features/bearing-editor'
import type {CatalogNode} from '@/features/catalog-tree'

import {bearingDisplayTree, catalogNodePath} from '../model/catalog-details'
import {filterBearingFirms} from '../model/catalog-search'

/** Хранит класс справочника и раскрывает модель при создании, выборе аналога или переходе по истории. */
export function useBearingTree(
    nodes: CatalogNode[] | undefined,
    selectedId: string | null,
    query: string,
    setSearch: (search: string) => void,
) {
    const location = useLocation()
    const navigationType = useNavigationType()
    const history = useRef<{key: string; modelId: string | null}>({
        key: location.key,
        modelId: null,
    })
    const [initialSelectedId] = useState(selectedId)
    const [chosenKind, setKind] = useState<BearingKind>()
    const [expandedPath, setExpandedPath] = useState<string[]>()
    const firms = useMemo(() => (nodes ? bearingDisplayTree(nodes) : []), [nodes])
    const initialItem = catalogNodePath(firms, initialSelectedId).at(-1)?.item
    const kind = chosenKind ?? bearingKindFromDetails(initialItem?.details ?? null)
    const filtered = useMemo(() => filterBearingFirms(firms, kind, query), [firms, kind, query])

    function revealPath(path: CatalogNode[], currentFirms: CatalogNode[]) {
        const target = path.at(-1)
        if (!target) return
        const {id, item} = target
        const nextKind = item ? bearingKindFromDetails(item.details) : kind
        if (item) setKind(nextKind)
        setExpandedPath(path.slice(0, -1).map(({id}) => id))
        if (
            query &&
            !catalogNodePath(filterBearingFirms(currentFirms, nextKind, query), id).length
        ) {
            setSearch('')
        }
    }

    function reveal(id: string, refreshedNodes?: CatalogNode[]) {
        const currentFirms = refreshedNodes ? bearingDisplayTree(refreshedNodes) : firms
        revealPath(catalogNodePath(currentFirms, id), currentFirms)
    }

    const revealHistoryModel = useEffectEvent((id: string) => {
        const path = catalogNodePath(firms, id)
        if (!path.at(-1)?.item) return
        history.current.modelId = null
        revealPath(path, firms)
    })

    useLayoutEffect(() => {
        if (location.key !== history.current.key) {
            history.current = {
                key: location.key,
                modelId:
                    navigationType === 'POP'
                        ? new URLSearchParams(location.search).get('node')
                        : null,
            }
        }
        const {modelId} = history.current
        if (modelId) revealHistoryModel(modelId)
    }, [firms, location, navigationType])

    return {firms, kind, setKind, filtered, expandedPath, reveal}
}
