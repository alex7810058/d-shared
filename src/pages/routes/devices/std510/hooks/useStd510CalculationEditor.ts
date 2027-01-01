import {useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {EditorTarget} from '../../../model/editor-mutation'
import type {RouteTreeView} from '../../../model/tree-view'
import type {RouteItem} from '../../../model/types'
import {existingRouteGroup} from '../../../utils/route-tree-actions'
import {fingerprint, selectionAfterDelete} from '../../../utils/utils'
import {
    prepareCalculationItem,
    type CalculationDraft,
    type CalculationItem,
    type CalculationSignal,
    type CalculationSourceRoute,
} from '../model/std510-calculation'
import {useStd510CalculationOptions} from './useStd510CalculationOptions'
import {useStd510CalculationSave} from './useStd510CalculationSave'

type Edit = {
    session: symbol | null
    base: CalculationDraft
    value: CalculationDraft
    source: CalculationSourceRoute
}

function draftFingerprint(draft: CalculationDraft) {
    return fingerprint({...draft, items: draft.items.toSorted((left, right) => left.id - right.id)})
}

/** Управляет черновиком в рабочей области и выбранной функцией дерева. */
export function useStd510CalculationEditor(
    page: RoutesPageModel,
    uid: number,
    onCleared?: () => void,
) {
    const {existing, message} = useStd510CalculationOptions(page, uid)
    const [edit, setEdit] = useState<Edit | null>(null)
    const [group, setGroup] = useState<RouteTreeView['group']>()
    const [additionDirty, setAdditionDirty] = useState(false)
    const pending =
        edit &&
        !page.calculationReadOnly &&
        edit.session === page.sessionId &&
        edit.base.id === page.route?.id
            ? edit
            : null
    const current =
        pending ??
        (existing && {
            session: page.sessionId,
            ...existing,
            value: existing.base,
        })
    const selected = group ? null : page.functionId
    const value = current?.value
    const source = current?.source
    const active = source?.items.find(({id}) => id === selected)
    const included = new Map(value?.items.map((item) => [item.id, item.diagnosisConfig]))
    const signal = active && included.get(active.id)?.[active.kind]
    const {busy, unconfirmed, save, resetRecovery} = useStd510CalculationSave(
        page,
        uid,
        current?.base,
        (saved) => {
            setAdditionDirty(false)
            setEdit(null)
            if (!saved.items.length) onCleared?.()
        },
    )
    const dirty = !!pending && draftFingerprint(pending.value) !== draftFingerprint(pending.base)
    useRouteProtection(page.routeNavigation, dirty || additionDirty, busy, false, false, !!current)

    const directionItems =
        group?.kind === 'direction'
            ? (source?.items ?? []).filter(
                  ({body}) =>
                      body.fulcrumNo === group.fulcrumNo && body.direction === group.direction,
              )
            : []
    const candidates = directionItems.filter(({id}) => !included.has(id))
    const defaultSource = candidates[0] ?? directionItems[0]
    const defaultSignal =
        defaultSource &&
        (current?.base?.items.find(({id}) => id === defaultSource.id)?.diagnosisConfig[
            defaultSource.kind
        ] ??
            defaultSource.body)
    const items: RouteItem[] = []
    for (const [sortOrder, {id, kind}] of (source?.items ?? []).entries()) {
        const config = included.get(id)?.[kind]
        if (!config) continue
        items.push({
            id,
            sortOrder,
            tagAddr: null,
            raw: {},
            enabled: true,
            measurementConfig: {[kind]: config},
        })
    }
    const canSave = !!(value && source && dirty && !additionDirty && !busy)
    const canRemoveItems = !!(
        current &&
        page.sessionId &&
        page.routes.isSuccess &&
        !page.unavailable &&
        !page.calculationReadOnly &&
        !additionDirty &&
        !busy &&
        !unconfirmed
    )

    function replaceItems(items: CalculationItem[], next: number | null) {
        if (!current) return
        setEdit({...current, value: {...current.value, items}})
        if (next !== selected) page.select('function', next === null ? '' : String(next))
    }

    function add(signal: CalculationSignal) {
        if (!current || busy || unconfirmed) return
        const result = prepareCalculationItem(signal, candidates)
        if ('error' in result) {
            toast.warning(result.error)
            return
        }
        replaceItems([...current.value.items, result.item], result.item.id)
        setGroup(undefined)
        setAdditionDirty(false)
    }

    function remove() {
        if (!current || busy || unconfirmed || selected === null) return
        const remaining = current.value.items.filter(({id}) => id !== selected)
        replaceItems(remaining, selectionAfterDelete(items, selected))
    }

    function removeItems(groupItems: RouteItem[]) {
        if (!current || !canRemoveItems || page.sessionId !== useSessionStore.getState().sessionId)
            return
        const ids = new Set(groupItems.map(({id}) => id))
        const remaining = current.value.items.filter(({id}) => !ids.has(id))
        if (remaining.length === current.value.items.length) return
        const next = selected !== null && ids.has(selected) ? (remaining[0]?.id ?? null) : selected
        replaceItems(remaining, next)
        if (
            group &&
            !existingRouteGroup(
                items.filter(({id}) => !ids.has(id)),
                group,
            )
        )
            setGroup(undefined)
    }

    function select(id: number) {
        if (current && !included.has(id)) return
        if (!dirty) setEdit(null)
        setGroup(undefined)
        setAdditionDirty(false)
        page.select('function', String(id))
    }

    function selectTarget(target: Exclude<EditorTarget, {kind: 'item'}>) {
        if (!current || busy) return
        const next = target.kind === 'route' ? undefined : target
        if (selected === null && fingerprint(group) === fingerprint(next)) return
        if (next?.kind === 'direction') {
            if (!pending) setEdit(current)
        } else if (!dirty) setEdit(null)
        setGroup(next)
        setAdditionDirty(false)
        if (page.functionId !== null) page.select('function', '')
    }

    function changeSignal(signal: CalculationSignal) {
        if (!current || !active || busy || unconfirmed) return
        const items = current.value.items.map((item) =>
            item.id === active.id ? {...item, diagnosisConfig: {[active.kind]: signal}} : item,
        )
        setEdit({...current, value: {...current.value, items}})
    }

    function submit() {
        if (!canSave || !value) return
        void save(value)
    }

    return {
        current,
        message,
        selected,
        items,
        group,
        defaultSignal,
        setAdditionDirty,
        busy,
        unconfirmed,
        signal,
        canSave,
        select,
        selectTarget,
        add,
        canRemove: !unconfirmed && selected !== null && included.has(selected),
        remove,
        canRemoveItems,
        removeItems,
        submit,
        changeSignal,
        canCancel: !busy && (dirty || additionDirty || unconfirmed),
        cancel: () => {
            if (unconfirmed) void page.routes.refetch()
            resetRecovery()
            setGroup(undefined)
            setAdditionDirty(false)
            setEdit(null)
        },
    }
}
