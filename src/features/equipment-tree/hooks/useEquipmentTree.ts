import {useQuery} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {useLocation, useSearchParams} from 'react-router'

import {getUnitList, queryKeys} from '@/shared/api'
import {paths} from '@/shared/config/routes'

import {equipmentRepository} from '../api/equipment-repository'
import {standardsRepository} from '../api/standards-repository'
import type {EquipmentRecord, EquipmentTreeTab} from '../model/equipment'
import {buildEquipmentTree, getEquipmentAncestors, getPlacedEquipment} from '../utils/utils'
import {parseEquipmentList} from '../utils/utils'

/** Загружает дерево; хранит поиск и выбор в URL, раскрытие веток — локально. */
export function useEquipmentTree() {
    const [params, setParams] = useSearchParams()
    const location = useLocation()
    const tab: EquipmentTreeTab =
        location.pathname === paths.database && params.get('tree') === 'standards'
            ? 'standards'
            : 'aggregates'
    const placements = useQuery({
        queryKey: queryKeys.equipment.placements,
        queryFn: equipmentRepository.getPlacements,
        retry: false,
        enabled: tab === 'aggregates',
    })
    const units = useQuery({
        queryKey: queryKeys.equipment.units,
        queryFn: getUnitList,
        select: (data) => parseEquipmentList(data, 'unit'),
        retry: false,
        enabled: tab === 'aggregates',
    })
    const standards = useQuery({
        queryKey: queryKeys.equipment.standards,
        queryFn: standardsRepository.getRecords,
        retry: false,
        enabled: tab === 'standards',
    })
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const searchKey = tab === 'standards' ? 'referenceQ' : 'q'
    const nodeKey = tab === 'standards' ? 'referenceNode' : 'node'
    const search = params.get(searchKey) ?? ''
    const records = useMemo<EquipmentRecord[]>(
        () =>
            getPlacedEquipment(
                tab === 'standards'
                    ? (standards.data?.records ?? [])
                    : [...(placements.data ?? []), ...(units.data ?? [])],
            ),
        [placements.data, units.data, standards.data, tab],
    )
    const selected = records.find((record) => record.id === params.get(nodeKey)) ?? null
    const tree = useMemo(() => buildEquipmentTree(records, search), [records, search])
    const ancestors = useMemo(
        () => getEquipmentAncestors(records, selected?.id ?? null),
        [records, selected?.id],
    )
    const selectedPath = useMemo(() => {
        if (!selected) return []
        const byId = new Map(records.map((record) => [record.id, record]))
        return [...ancestors]
            .reverse()
            .filter((id) => id !== selected.id)
            .flatMap((id) => (byId.has(id) ? [byId.get(id)!.name] : []))
            .concat(selected.name)
    }, [records, ancestors, selected])
    const loading =
        tab === 'standards' ? standards.isPending : placements.isPending || units.isPending
    const error = tab === 'standards' ? standards.isError : placements.isError || units.isError
    const partial = tab === 'standards' && standards.data?.partial
    const state = loading
        ? 'loading'
        : error && !records.length
          ? 'error'
          : error || tree.partial || partial
            ? 'partial'
            : !records.length
              ? 'empty'
              : 'ready'
    function update(key: string, value: string, replace = false, created = false) {
        setParams(
            (current) => {
                const next = new URLSearchParams(current)
                if (created) next.delete(searchKey)
                if (value) next.set(key, value)
                else next.delete(key)
                return next
            },
            {replace},
        )
    }
    // Ответ на удаление может прийти уже после перехода по истории
    // в другую базу. Меняем только ссылку на удалённый узел в текущем адресе.
    const forget = useRef<((id: string) => void) | null>(null)
    useLayoutEffect(() => {
        forget.current = (id) => {
            const key = /^(unit|placement):standard:/.test(id) ? 'referenceNode' : 'node'
            const requested = params.get(key)
            if (!requested) return
            if (
                requested !== id &&
                !(
                    id.startsWith('placement:standard:') &&
                    getEquipmentAncestors(standards.data?.records ?? [], requested).has(id)
                )
            )
                return
            const next = new URLSearchParams(params)
            next.delete(key)
            if (key === nodeKey) {
                next.delete('dbBlock')
                next.delete('dbTab')
            }
            setParams(next, {replace: true})
        }
        return () => {
            forget.current = null
        }
    }, [nodeKey, params, setParams, standards.data])
    return {
        tab,
        setTab: (value: EquipmentTreeTab) => update('tree', value === 'standards' ? value : ''),
        records,
        nodes: tree.nodes,
        selected,
        selectedPath,
        search,
        state,
        expanded: new Set([...expanded, ...ancestors]),
        select: (id: string, created = false) => update(nodeKey, id, false, created),
        forget: (id: string) => forget.current?.(id),
        setSearch: (value: string) => update(searchKey, value, true),
        toggle: (id: string) => {
            const hidesSelection = tab === 'aggregates' && !search.trim() && ancestors.has(id)
            setExpanded((current) => {
                const next = new Set(current)
                if (hidesSelection || next.has(id)) next.delete(id)
                else next.add(id)
                return next
            })
            if (hidesSelection) update(nodeKey, '')
        },
        retry: () => {
            if (tab === 'standards') {
                void standards.refetch()
                return
            }
            void placements.refetch()
            void units.refetch()
        },
    }
}
