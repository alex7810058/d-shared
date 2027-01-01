import {useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {flushSync} from 'react-dom'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {EditorConfigFields} from '../../../model/editor-config'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {saveMeasureRouteSelection} from '../../../utils/route-selection'
import {fingerprint, selectionAfterDelete, unwrap} from '../../../utils/utils'
import {
    saveCalculationChange,
    saveStd500CalculationDeletions,
    type CalculationTarget,
    type CoverageDecision,
} from '../api/std500-calculation-change'
import {validCalculationFields, calculationEditError} from '../model/calculation-function'
import {calculationStandardFamily} from '../model/calculation-standard-family'
import {useDeviceCalculationCapabilities} from './useDeviceCalculationCapabilities'

type Draft = {base: RouteItem; body: EditorConfigFields | null}
type GroupRemoval = {
    baseIds: number[]
    items: Map<number, RouteItem>
    target: CalculationTarget
    attempt: {coversBaseline: boolean} | null
}
type Coverage = Extract<Awaited<ReturnType<typeof saveCalculationChange>>, {status: 'uncovered'}>

/** Хранит правку функции или удаление групп и обновляет маршрут по ответу контрольного чтения. */
export function useStd500CalculationEdit(
    page: RoutesPageModel,
    onLastRemoved: (measureRouteId: number) => void,
    batchActive = false,
) {
    const route = page.route
    const family = calculationStandardFamily(route?.raw)
    const standard = family === 'STD500' && !batchActive
    const capabilities = useDeviceCalculationCapabilities(
        standard && page.sessionId ? family : undefined,
    )
    const measureRouteId = route?.raw.measureRouteId
    const item = standard ? route?.items.find((row) => row.id === page.functionId) : undefined
    const [draft, setDraft] = useState<Draft | null>(null)
    const [groupRemoval, setGroupRemoval] = useState<GroupRemoval | null>(null)
    const target =
        groupRemoval?.target ??
        (route && typeof measureRouteId === 'number'
            ? {uid: route.uid, measureRouteId, diagnosticRouteId: route.id}
            : undefined)
    if (draft && (!item || draft.base.id !== item.id)) setDraft(null)
    const selected = draft && draft.base.id === item?.id ? draft : null
    const groupItemRemoved =
        page.functionId !== null && groupRemoval?.items.has(page.functionId) === true
    const body = selected
        ? selected.body
        : groupItemRemoved
          ? null
          : item && unwrap(item.measurementConfig)?.body
    const singleDirty =
        !!selected &&
        (selected.body === null ||
            fingerprint({standard: selected.body}) !== fingerprint(selected.base.measurementConfig))
    const dirty = singleDirty || groupRemoval !== null
    const [busy, setBusy] = useState(false)
    const [coverage, setCoverage] = useState<Coverage | null>(null)
    const client = useQueryClient()
    const writing = useRef(false)
    const mounted = useRef(true)
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    const isCurrent = () =>
        mounted.current && page.sessionId === useSessionStore.getState().sessionId
    const enabled = !!(
        standard &&
        page.sessionId &&
        !page.calculationReadOnly &&
        page.routes.isSuccess
    )
    const editable = enabled && !page.unavailable && !!item && !groupRemoval
    const canSaveGroups =
        enabled &&
        (!page.unavailable || !!groupRemoval?.attempt) &&
        !!target &&
        capabilities.data?.deleteGroup === true &&
        !singleDirty &&
        !busy
    const canRemoveItems = canSaveGroups && !groupRemoval?.attempt
    useRouteProtection(page.routeNavigation, dirty, busy, singleDirty, busy, standard)
    function change(next: EditorConfigFields | null) {
        if (!editable || !item || writing.current) return
        setDraft({base: selected?.base ?? item, body: next})
        setCoverage(null)
    }
    function removeItems(items: RouteItem[]) {
        if (!canRemoveItems || !route || !target || writing.current || !isCurrent()) return
        const ids = new Set(items.map(({id}) => id))
        const matches = route.items.filter(({id}) => id > 0 && ids.has(id))
        if (!matches.length) return
        setDraft(null)
        setGroupRemoval((current) => {
            const next = new Map(current?.items)
            for (const match of matches) {
                if (!next.has(match.id)) next.set(match.id, match)
            }
            return {
                baseIds: current?.baseIds ?? route.items.map(({id}) => id),
                items: next,
                target: current?.target ?? target,
                attempt: null,
            }
        })
    }
    function cancel() {
        if (writing.current) return
        setCoverage(null)
        setDraft(null)
        setGroupRemoval(null)
        void page.routes.refetch()
    }
    const canSave = groupRemoval
        ? canSaveGroups
        : editable && singleDirty && !busy && (!body || validCalculationFields(body))
    async function save(coverageDecision: CoverageDecision = 'check') {
        if (!canSave || !target || writing.current || !isCurrent()) return
        setCoverage(null)
        writing.current = true
        setBusy(true)
        try {
            let result
            if (groupRemoval) {
                if (!groupRemoval.attempt)
                    setGroupRemoval({
                        ...groupRemoval,
                        attempt: {
                            coversBaseline:
                                groupRemoval.baseIds.every((id) => groupRemoval.items.has(id)) &&
                                route?.items.every(({id}) => groupRemoval.items.has(id)) === true,
                        },
                    })
                result = await saveStd500CalculationDeletions(
                    target,
                    [...groupRemoval.items.values()].map(({id, measurementConfig}) => ({
                        itemId: id,
                        expectedDiagnosisConfig: measurementConfig,
                        diagnosisConfig: null,
                    })),
                    isCurrent,
                    groupRemoval.attempt ?? undefined,
                )
            } else if (selected) {
                result = await saveCalculationChange(
                    {
                        ...target,
                        itemId: selected.base.id,
                        expectedDiagnosisConfig: selected.base.measurementConfig,
                        diagnosisConfig: selected.body && {standard: selected.body},
                    },
                    coverageDecision,
                    isCurrent,
                )
            } else return
            if (!isCurrent()) return
            if (result.status === 'uncovered') {
                setCoverage(result)
                return
            }
            const {uid, measureRouteId, diagnosticRouteId} = target
            const key = queryKeys.routesEditor.list(uid, true)
            await client.cancelQueries({queryKey: key, exact: true}, {revert: false})
            if (!isCurrent()) return
            const userId = useSessionStore.getState().user?.id
            flushSync(() => {
                if (!result.route) {
                    onLastRemoved(measureRouteId)
                    if (userId !== undefined) saveMeasureRouteSelection(userId, uid, measureRouteId)
                }
                setDraft(null)
                setGroupRemoval(null)
                setBusy(false)
                client.setQueryData<MeasureRoute[]>(key, (rows) =>
                    rows?.flatMap((row) =>
                        row.id !== diagnosticRouteId ? [row] : result.route ? [result.route] : [],
                    ),
                )
            })
            if (!result.route) page.select('route', '')
            else if (selected?.body === null && route) {
                const next = selectionAfterDelete(route.items, selected.base.id, result.route.items)
                page.select('function', String(next ?? ''))
            } else if (groupItemRemoved) page.select('function', '')
            void client.invalidateQueries({
                queryKey: queryKeys.home.diagnosisRoute(uid, diagnosticRouteId),
            })
            void client.invalidateQueries({
                queryKey: queryKeys.home.diagnosisRoute(uid, null),
            })
            toast.success(
                groupRemoval
                    ? 'Изменения расчётного маршрута сохранены.'
                    : selected?.body
                      ? 'Функция расчёта сохранена.'
                      : 'Функция расчёта удалена.',
            )
        } catch (error) {
            if (isCurrent()) toast.error(calculationEditError(error))
        } finally {
            if (coverageDecision === 'addSignal' && isCurrent())
                void client.invalidateQueries({
                    queryKey: queryKeys.routesEditor.list(target.uid, false),
                })
            writing.current = false
            if (isCurrent()) setBusy(false)
        }
    }
    return {
        standard,
        family,
        body,
        dirty,
        busy,
        editable,
        removed: groupItemRemoved || selected?.body === null,
        removedIds: groupRemoval ? [...groupRemoval.items.keys()] : [],
        canRemoveItems,
        removeItems,
        canSave,
        cancel,
        change,
        save,
        coverage,
        closeCoverage: () => setCoverage(null),
    }
}
