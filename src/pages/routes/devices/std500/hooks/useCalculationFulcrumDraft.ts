import {useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {flushSync} from 'react-dom'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {Std500Direction} from '../../../model/editor-mutation'
import type {MeasureRoute} from '../../../model/types'
import {routeItemInGroup, type CalculationRouteGroup} from '../../../utils/route-tree-actions'
import {fingerprint} from '../../../utils/utils'
import type {CalculationRouteLoadPlan} from '../api/calculation-route-load'
import {
    previewCalculationStandardFulcrum,
    saveCalculationStandardFulcrums,
    type CalculationFulcrumOperation,
    type CalculationFulcrumTarget,
    type CalculationSourceConfigs,
} from '../api/calculation-standard-fulcrum'
import {
    calculationStandardFamily,
    calculationStandardRevision,
    type CalculationStandardFamily,
} from '../model/calculation-standard-family'
import {
    calculationFulcrumGroup,
    previewCalculationFulcrumItems,
    type CalculationFulcrumDraft,
} from '../utils/calculation-fulcrum-draft'
import {upsertCalculationRoute} from '../utils/calculation-route-cache'
import {useDeviceCalculationCapabilities} from './useDeviceCalculationCapabilities'

function errorText(error: unknown, fallback: string, loadingRoute = false) {
    const code = error instanceof Error ? error.message : ''
    if (/\bSTD500_CALCULATION_ROUTE_CHANGED\b/.test(code))
        return loadingRoute
            ? 'Исходный или текущий расчётный маршрут изменился. Повторите загрузку.'
            : 'Состав расчётного маршрута изменился. Проверьте обновлённый маршрут.'
    if (/\bSTD500_CALCULATION_ROUTE_BUSY\b/.test(code))
        return 'Расчётный маршрут занят другой операцией. Повторите попытку.'
    if (/\bSTD500_CALCULATION_COMMENT_TOO_LONG\b/.test(code))
        return 'После переноса комментарий к функции превышает 255 символов.'
    if (/\bSTD500_CALCULATION_LOAD_OUT_OF_RANGE\b/.test(code))
        return 'Состав опор изменился. Повторите загрузку и проверьте отсутствующие опоры.'
    return fallback
}

/** Удерживает планы формирования опор и направлений до общей записи. */
export function useCalculationFulcrumDraft({
    page,
    source,
    occupied,
    draft,
    setDraft,
    revealGroup,
    acceptSaved,
}: {
    page: RoutesPageModel
    source: {family?: CalculationStandardFamily; measureRouteId?: number}
    occupied: boolean
    draft: CalculationFulcrumDraft | null
    setDraft: (draft: CalculationFulcrumDraft | null) => void
    revealGroup: (group?: CalculationRouteGroup) => void
    acceptSaved: (route: MeasureRoute) => void
}) {
    const route = page.route
    const savedFamily = calculationStandardFamily(route?.raw)
    const family = savedFamily ?? (!route?.items.length ? source.family : undefined)
    const revision = savedFamily ? calculationStandardRevision(route?.raw) : null
    const measureRouteId = savedFamily ? route?.raw.measureRouteId : source.measureRouteId
    const target: CalculationFulcrumTarget | undefined =
        family &&
        revision !== undefined &&
        typeof measureRouteId === 'number' &&
        page.uid !== null &&
        !page.calculationReadOnly
            ? {
                  uid: page.uid,
                  measureRouteId,
                  diagnosticRouteId: route?.id ?? null,
                  expectedRevision: revision,
                  calculationFamily: family,
              }
            : undefined
    const capabilities = useDeviceCalculationCapabilities(target ? family : undefined)
    const ready = !!(
        target &&
        capabilities.data?.fulcrums &&
        page.sessionId &&
        page.routes.isSuccess &&
        !page.unavailable &&
        !occupied
    )
    const currentTarget = draft?.target ?? target
    const matchesDraft =
        !draft ||
        (target?.diagnosticRouteId === draft.target.diagnosticRouteId &&
            target?.measureRouteId === draft.target.measureRouteId &&
            target?.expectedRevision === draft.target.expectedRevision &&
            target?.calculationFamily === draft.target.calculationFamily)
    const client = useQueryClient()
    const [picker, setPicker] = useState(false)
    const [duplicate, setDuplicate] = useState<CalculationFulcrumOperation | null>(null)
    const [confirming, setConfirming] = useState(false)
    const [busy, setBusy] = useState(false)
    const working = useRef(false)
    const mounted = useRef(false)
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    const isCurrent = () =>
        mounted.current && page.sessionId === useSessionStore.getState().sessionId
    useRouteProtection(page.routeNavigation, !!draft, busy, false, busy)

    async function run(
        operation: () => Promise<void>,
        fallback: string,
        refreshAfterError = false,
    ) {
        if (working.current || !isCurrent()) return
        working.current = true
        setBusy(true)
        try {
            await operation()
        } catch (error) {
            if (!isCurrent()) return
            toast.error(errorText(error, fallback, refreshAfterError && !!draft?.routeLoad))
            if (
                refreshAfterError ||
                (error instanceof Error &&
                    /STD500_CALCULATION_ROUTE_(?:CHANGED|BUSY)\b/.test(error.message))
            )
                await page.routes.refetch()
        } finally {
            working.current = false
            if (isCurrent()) setBusy(false)
        }
    }

    async function loadPlan(scope: CalculationFulcrumOperation) {
        if (!ready || !matchesDraft || !currentTarget) return
        setDuplicate(null)
        await run(
            async () => {
                const plan = await previewCalculationStandardFulcrum(
                    currentTarget,
                    scope,
                    isCurrent,
                )
                if (!isCurrent()) return
                const plans = (draft?.plans ?? []).filter(
                    (saved) =>
                        saved.fulcrumNo !== scope.fulcrumNo || saved.direction !== scope.direction,
                )
                const group = calculationFulcrumGroup(scope)
                flushSync(() => {
                    setDraft({
                        target: currentTarget,
                        plans: [...plans, plan],
                        lastGroup: group,
                        routeLoad: draft?.routeLoad,
                    })
                    setPicker(false)
                    setBusy(false)
                })
                revealGroup(group)
            },
            scope.sourceConfigs
                ? 'Не удалось подготовить вставку расчётного маршрута.'
                : scope.direction
                  ? 'Не удалось сформировать стандартный маршрут направления.'
                  : 'Не удалось сформировать стандартный маршрут опоры.',
        )
    }

    function choose(scope: CalculationFulcrumOperation) {
        if (!ready || !matchesDraft || working.current) return
        if (
            scope.sourceConfigs
                ? !capabilities.data?.groupPaste
                : scope.direction && (!capabilities.data?.directions || scope.fulcrumNo >= 1000)
        )
            return
        const group = calculationFulcrumGroup(scope)
        const items = previewCalculationFulcrumItems(
            route?.items ?? [],
            draft?.plans,
            draft?.routeLoad?.items,
        )
        if (items.some((item) => routeItemInGroup(item, group))) setDuplicate(scope)
        else if (!scope.sourceConfigs) void loadPlan(scope)
    }

    function stageLoad(plan: CalculationRouteLoadPlan, previewTarget: CalculationFulcrumTarget) {
        if (
            !ready ||
            !matchesDraft ||
            !currentTarget ||
            !capabilities.data?.load ||
            working.current ||
            !isCurrent() ||
            fingerprint(currentTarget) !== fingerprint(previewTarget)
        )
            return false
        setDraft({target: currentTarget, plans: [], routeLoad: plan})
        revealGroup()
        return true
    }

    const canSave = ready && !!draft && matchesDraft && !picker && !busy
    async function save() {
        if (!draft || !canSave) return
        const hasScopedPlans = draft.plans.some(
            ({direction, sourceConfigs}) => direction || sourceConfigs,
        )
        setConfirming(false)
        await run(
            async () => {
                const saved = await saveCalculationStandardFulcrums(
                    draft.target,
                    hasScopedPlans
                        ? draft.plans
                        : draft.plans.toSorted((a, b) => a.fulcrumNo - b.fulcrumNo),
                    isCurrent,
                    draft.routeLoad,
                )
                if (!isCurrent()) return
                const {uid} = draft.target
                const key = queryKeys.routesEditor.list(uid, true)
                await client.cancelQueries({queryKey: key, exact: true}, {revert: false})
                if (!isCurrent()) return
                flushSync(() => {
                    acceptSaved(saved)
                    setDraft(null)
                    setBusy(false)
                    client.setQueryData<MeasureRoute[]>(key, (rows) =>
                        upsertCalculationRoute(rows, saved),
                    )
                })
                if (page.route?.id !== saved.id || page.selectedId !== saved.id)
                    page.select('route', String(saved.id))
                else if (page.functionId !== null) page.select('function', '')
                void client.invalidateQueries({
                    queryKey: queryKeys.home.diagnosisRoute(uid, saved.id),
                })
                void client.invalidateQueries({queryKey: queryKeys.home.diagnosisRoute(uid, null)})
                toast.success(
                    draft.routeLoad
                        ? 'Расчётный маршрут сохранён.'
                        : hasScopedPlans
                          ? 'Стандартные наборы сохранены.'
                          : 'Маршруты опор сохранены.',
                )
            },
            draft.routeLoad
                ? 'Не удалось подтвердить сохранение загруженного расчётного маршрута.'
                : hasScopedPlans
                  ? 'Не удалось подтвердить сохранение стандартных наборов.'
                  : 'Не удалось подтвердить сохранение стандартных наборов опор.',
            true,
        )
    }

    function cancel() {
        if (working.current) return
        setDraft(null)
        setConfirming(false)
        setDuplicate(null)
        setPicker(false)
    }

    return {
        family: draft?.target.calculationFamily ?? family,
        available: !!draft || (!!target && capabilities.data?.fulcrums === true),
        directionsAvailable: !!target && capabilities.data?.directions === true,
        groupPasteAvailable: !!target && capabilities.data?.groupPaste === true,
        loadTarget: capabilities.data?.load ? currentTarget : undefined,
        stageLoad,
        enabled: ready && matchesDraft && !busy,
        busy,
        picker,
        dirty: !!draft,
        open: () => setPicker(true),
        closePicker: () => setPicker(false),
        duplicate,
        choose: (fulcrumNo: number) => choose({fulcrumNo}),
        chooseDirection: (fulcrumNo: number, direction: Std500Direction) =>
            choose({fulcrumNo, direction}),
        pasteGroup: (group: CalculationRouteGroup, sourceConfigs: CalculationSourceConfigs) =>
            choose({
                fulcrumNo: group.fulcrumNo,
                ...(group.kind === 'direction' && {direction: group.direction}),
                sourceConfigs,
            }),
        replace: () => duplicate !== null && void loadPlan(duplicate),
        keep: () => setDuplicate(null),
        canSave,
        confirming,
        requestSave: () => setConfirming(true),
        dismissSave: () => setConfirming(false),
        save,
        cancel,
    }
}
