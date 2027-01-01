import {useQueryClient} from '@tanstack/react-query'
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {EditorConfigFields} from '../../../model/editor-config'
import type {MeasureRoute} from '../../../model/types'
import {
    previewCalculationStandardFunction,
    saveCalculationStandardFunction,
    type CalculationManualCoverage,
    type CalculationManualTarget,
} from '../api/calculation-standard-function'
import type {CoverageDecision} from '../api/std500-calculation-change'
import {calculationEditError, calculationWireFields} from '../model/calculation-function'
import type {
    CalculationDirection,
    CalculationManualPlan,
} from '../model/calculation-manual-function'
import {
    calculationStandardFamily,
    calculationStandardRevision,
    hasDeviceCalculationProfile,
} from '../model/calculation-standard-family'
import {upsertCalculationRoute} from '../utils/calculation-route-cache'
import {useDeviceCalculationCapabilities} from './useDeviceCalculationCapabilities'

type FlowStep =
    | {phase: 'duplicate'}
    | {phase: 'coverage'; coverage: CalculationManualCoverage}
    | {phase: 'draft'; decision: CoverageDecision}
    | {phase: 'confirm'; decision: CoverageDecision}
    | {phase: 'save-coverage'; coverage: CalculationManualCoverage}
type FlowState = ({plan: CalculationManualPlan} & FlowStep) | {phase: 'stale'}

const staleRoute = 'Состав расчётного маршрута изменился. Проверьте обновлённый маршрут.'

/** Собирает ручное добавление в один черновик до общего сохранения маршрута. */
export function useCalculationManualFunction(
    page: RoutesPageModel,
    direction: CalculationDirection | undefined,
    occupied: boolean,
) {
    const route = page.route
    const family = calculationStandardFamily(route?.raw)
    const revision = calculationStandardRevision(route?.raw)
    const measureRouteId = route?.raw.measureRouteId
    const target: CalculationManualTarget | undefined =
        route &&
        family &&
        revision &&
        typeof measureRouteId === 'number' &&
        !page.calculationReadOnly
            ? {
                  uid: route.uid,
                  measureRouteId,
                  diagnosticRouteId: route.id,
                  expectedRevision: revision,
                  calculationFamily: family,
              }
            : undefined
    const capabilities = useDeviceCalculationCapabilities(page.sessionId ? family : undefined)
    const available = !!(target && capabilities.data?.manualFunction)
    const enabled = !!(
        available &&
        (!hasDeviceCalculationProfile(family) || capabilities.data?.edit) &&
        page.sessionId &&
        page.routes.isSuccess &&
        !page.unavailable &&
        !occupied
    )
    const {sessionId} = page
    const [state, setState] = useState<({session: symbol | null} & FlowState) | null>(null)
    const active = state?.session === sessionId ? state : null
    const flow = active?.phase === 'stale' ? null : active
    const [busy, setBusy] = useState(false)
    const [formDirty, setFormDirty] = useState(false)
    const [formVersion, setFormVersion] = useState(0)
    const [formSession, setFormSession] = useState(sessionId)
    if (formSession !== sessionId) {
        setFormSession(sessionId)
        setFormDirty(false)
        setFormVersion((current) => current + 1)
    }
    const working = useRef(false)
    const mounted = useRef(false)
    const client = useQueryClient()
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    const isCurrent = () =>
        mounted.current && sessionId !== null && sessionId === useSessionStore.getState().sessionId
    const prepared =
        flow?.phase === 'draft' || flow?.phase === 'confirm' || flow?.phase === 'save-coverage'
            ? flow.plan
            : undefined
    const canSave =
        enabled &&
        !!prepared &&
        !busy &&
        prepared.request.expectedRevision === revision &&
        flow?.phase === 'draft'
    useRouteProtection(page.routeNavigation, !!flow || formDirty, busy, !!flow, busy)
    if (flow && !busy && flow.plan.request.expectedRevision !== revision)
        setState({session: sessionId, phase: 'stale'})
    useEffect(() => {
        if (active?.phase === 'stale') toast.error(staleRoute)
    }, [active])

    function setFlow(plan: CalculationManualPlan, step: FlowStep) {
        setState({session: sessionId, plan, ...step})
    }

    function clear(resetForm: boolean) {
        setState(null)
        if (resetForm) {
            setFormDirty(false)
            setFormVersion((current) => current + 1)
        }
    }

    function cancel() {
        if (!working.current) clear(true)
    }

    async function run(operation: () => Promise<void>, save?: CoverageDecision) {
        if (working.current || !isCurrent()) return
        working.current = true
        setBusy(true)
        try {
            await operation()
        } catch (error) {
            if (!isCurrent()) return
            const code = error instanceof Error ? error.message : ''
            const stale = /STD500_CALCULATION_ROUTE_CHANGED\b/.test(code)
            if (stale) {
                clear(false)
                toast.error(staleRoute)
            } else if (/STD500_CALCULATION_ROUTE_BUSY\b/.test(code))
                toast.error('Расчётный маршрут занят другой операцией. Повторите попытку.')
            else toast.error(calculationEditError(error))
            if (save === 'addSignal')
                void client.invalidateQueries({
                    queryKey: queryKeys.routesEditor.list(page.uid, false),
                })
            if (save || stale) await page.routes.refetch()
        } finally {
            working.current = false
            if (mounted.current) setBusy(false)
        }
    }

    function prepare(plan: CalculationManualPlan) {
        const {preview} = plan
        setFlow(
            plan,
            preview.status === 'uncovered'
                ? {phase: 'coverage', coverage: preview}
                : {phase: 'draft', decision: 'check'},
        )
    }

    function add(body: EditorConfigFields) {
        if (!target || !family || !direction || !enabled || flow || !route) return
        void run(async () => {
            const {fulcrumNo, direction: axis} = direction
            const request = {
                ...target,
                diagnosisConfig: {
                    standard: calculationWireFields({...body, fulcrumNo, direction: axis}),
                },
            }
            const preview = await previewCalculationStandardFunction(request, isCurrent)
            if (!isCurrent()) return
            const plan = {request, preview}
            if (preview.duplicateItemId !== null) {
                if (!route.items.some(({id}) => id === preview.duplicateItemId))
                    throw Error('STD500_CALCULATION_ROUTE_CHANGED')
                setFlow(plan, {phase: 'duplicate'})
            } else prepare(plan)
        })
    }

    function save(plan: CalculationManualPlan, decision: CoverageDecision) {
        if (!enabled || !route || plan.request.expectedRevision !== revision || working.current)
            return
        setFlow(plan, {phase: 'draft', decision})
        void run(async () => {
            const {request, preview} = plan
            const result = await saveCalculationStandardFunction(
                request,
                preview.duplicateItemId,
                decision,
                route,
                isCurrent,
            )
            if (!isCurrent()) return
            if (result.status === 'uncovered') {
                setFlow(plan, {phase: 'save-coverage', coverage: result})
                return
            }
            const {uid, diagnosticRouteId} = request
            const diagnosticKey = queryKeys.routesEditor.list(uid, true)
            const measureKey = queryKeys.routesEditor.list(uid, false)
            await Promise.all([
                client.cancelQueries({queryKey: diagnosticKey, exact: true}, {revert: false}),
                result.measurements &&
                    client.cancelQueries({queryKey: measureKey, exact: true}, {revert: false}),
            ])
            if (!isCurrent()) return
            client.setQueryData<MeasureRoute[]>(diagnosticKey, (routes) =>
                upsertCalculationRoute(routes, result.route),
            )
            if (result.measurements) client.setQueryData(measureKey, result.measurements)
            clear(true)
            void client.invalidateQueries({
                queryKey: queryKeys.home.diagnosisRoute(uid, diagnosticRouteId),
            })
            void client.invalidateQueries({queryKey: queryKeys.home.diagnosisRoute(uid, null)})
            toast.success('Функция расчёта сохранена.')
        }, decision)
    }

    return {
        family,
        available,
        enabled,
        add,
        busy,
        prepared,
        formDirty,
        setFormDirty,
        formVersion,
        locked: busy || !!flow,
        duplicate: flow?.phase === 'duplicate' ? direction : undefined,
        replace: () => flow?.phase === 'duplicate' && prepare(flow.plan),
        reject: () => clear(false),
        coverage:
            flow?.phase === 'coverage' || flow?.phase === 'save-coverage'
                ? flow.coverage
                : undefined,
        staging: flow?.phase === 'coverage',
        chooseCoverage: (decision: CoverageDecision) => {
            if (flow?.phase === 'coverage') setFlow(flow.plan, {phase: 'draft', decision})
            else if (flow?.phase === 'save-coverage') save(flow.plan, decision)
        },
        canSave,
        confirming: flow?.phase === 'confirm',
        requestSave: () =>
            canSave &&
            flow?.phase === 'draft' &&
            setFlow(flow.plan, {phase: 'confirm', decision: flow.decision}),
        dismissSave: () =>
            flow?.phase === 'confirm' &&
            setFlow(flow.plan, {phase: 'draft', decision: flow.decision}),
        confirmSave: () => flow?.phase === 'confirm' && save(flow.plan, flow.decision),
        canCancel: !busy && (!!flow || formDirty),
        cancel,
    }
}
