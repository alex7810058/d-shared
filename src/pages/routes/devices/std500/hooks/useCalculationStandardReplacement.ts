import {useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {flushSync} from 'react-dom'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {
    replaceCalculationStandard,
    type CalculationStandardReplacement,
} from '../api/replace-calculation-standard'
import {
    calculationStandardFamily,
    calculationReplacementRevision,
    readLegacyCalculationReplacement,
    type CalculationStandardFamily,
} from '../model/calculation-standard-family'
import {upsertCalculationRoute} from '../utils/calculation-route-cache'
import {useDeviceCalculationCapabilities} from './useDeviceCalculationCapabilities'

type Confirmation = {
    target: CalculationStandardReplacement
    family: CalculationStandardFamily
    sessionId: symbol | null
}

/** Подтверждает замену расчёта стандартным и обновляет редактор по сохранённому составу. */
export function useCalculationStandardReplacement(page: RoutesPageModel, blocked: boolean) {
    const route = page.route
    const markedFamily = calculationStandardFamily(route?.raw)
    const legacy = markedFamily ? undefined : readLegacyCalculationReplacement(route?.raw)
    const family = markedFamily ?? legacy?.family
    const revision = markedFamily ? calculationReplacementRevision(route?.raw) : legacy?.revision
    const measureRouteId = route?.raw.measureRouteId
    const available = !!route?.items.length && !page.calculationReadOnly
    const target =
        available &&
        family &&
        revision &&
        route &&
        typeof measureRouteId === 'number' &&
        Number.isSafeInteger(measureRouteId) &&
        measureRouteId > 0 &&
        route.raw.measureRouteUnavailable !== true
            ? {
                  uid: route.uid,
                  measureRouteId,
                  diagnosticRouteId: route.id,
                  expectedRevision: revision,
              }
            : undefined
    const capabilities = useDeviceCalculationCapabilities(
        target && page.sessionId ? family : undefined,
    )
    const enabled = !!(
        target &&
        capabilities.data?.replace &&
        !blocked &&
        !page.unavailable &&
        page.routes.isSuccess &&
        page.sessionId
    )
    const client = useQueryClient()
    const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
    const confirming =
        !!confirmation &&
        !!target &&
        confirmation.sessionId === page.sessionId &&
        confirmation.family === family &&
        confirmation.target.uid === target.uid &&
        confirmation.target.diagnosticRouteId === target.diagnosticRouteId &&
        confirmation.target.measureRouteId === target.measureRouteId &&
        confirmation.target.expectedRevision === target.expectedRevision
    if (confirmation && !confirming) setConfirmation(null)
    const [busy, setBusy] = useState(false)
    const writing = useRef(false)
    const mounted = useRef(false)
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    useRouteProtection(page.routeNavigation, false, busy, false, busy)

    function open() {
        if (!enabled || !target || !family || writing.current) return
        setConfirmation({target, family, sessionId: page.sessionId})
    }

    async function apply() {
        if (!confirmation || !confirming || !enabled || writing.current) return
        const {uid, diagnosticRouteId} = confirmation.target
        const isCurrent = () =>
            mounted.current && page.sessionId === useSessionStore.getState().sessionId
        if (!isCurrent()) return
        writing.current = true
        setBusy(true)
        setConfirmation(null)
        let resetSelection = false
        try {
            const saved = await replaceCalculationStandard(
                confirmation.target,
                confirmation.family,
                isCurrent,
            )
            if (!isCurrent()) return
            const key = queryKeys.routesEditor.list(uid, true)
            await client.cancelQueries({queryKey: key, exact: true}, {revert: false})
            if (!isCurrent()) return
            client.setQueryData<MeasureRoute[]>(key, (rows) => upsertCalculationRoute(rows, saved))
            resetSelection = page.functionId !== null
            toast.success('Стандартный расчётный маршрут сформирован.')
        } catch (error) {
            if (!isCurrent()) return
            const code = error instanceof Error ? error.message : ''
            let message = 'Не удалось подтвердить замену расчётного маршрута.'
            if (/\bSTD500_CALCULATION_ROUTE_CHANGED\b/.test(code))
                message =
                    'Состав расчётного маршрута изменился. Проверьте обновлённый маршрут перед заменой.'
            else if (/\bSTD500_CALCULATION_ROUTE_BUSY\b/.test(code))
                message = 'Расчётный маршрут занят другой операцией. Повторите попытку.'
            toast.error(message)
            const {data} = await page.routes.refetch()
            const saved = data?.find((row) => row.id === diagnosticRouteId)
            resetSelection =
                page.functionId !== null &&
                !!saved &&
                !saved.items.some((item) => item.id === page.functionId)
        } finally {
            writing.current = false
            if (isCurrent()) {
                flushSync(() => setBusy(false))
                if (resetSelection) page.select('function', '')
                void client.invalidateQueries({
                    queryKey: queryKeys.home.diagnosisRoute(uid, diagnosticRouteId),
                })
                void client.invalidateQueries({queryKey: queryKeys.home.diagnosisRoute(uid, null)})
            }
        }
    }

    return {
        available,
        enabled: enabled && !busy,
        busy,
        confirming,
        open,
        close: () => setConfirmation(null),
        apply,
    }
}
