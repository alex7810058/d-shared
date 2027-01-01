import {useQuery} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {parseEquipmentList} from '@/features/equipment-tree'
import {getUnitList, queryKeys} from '@/shared/api'

import {etalonRouteRepository} from '../../../api/etalon-route-repository'
import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import {
    previewCalculationRouteLoad,
    type CalculationRouteLoadPlan,
    type CalculationRouteLoadSource,
} from '../api/calculation-route-load'
import type {CalculationFulcrumTarget} from '../api/calculation-standard-fulcrum'

type SourceKind = CalculationRouteLoadSource['kind']
type LoadSelection = {sessionId: symbol; kind: SourceKind; id: string}
type Confirmation = {
    plan: CalculationRouteLoadPlan
    target: CalculationFulcrumTarget
    name: string
    phase: 'replace' | 'outside'
}

function previewError(code: string) {
    if (/\bSTD500_CALCULATION_LOAD_ETALON_UNAVAILABLE\b/.test(code))
        return 'В этом эталоне нет сохранённого расчётного маршрута.'
    if (/\bSTD500_CALCULATION_LOAD_SOURCE_EMPTY\b/.test(code))
        return 'Расчётный маршрут источника пуст.'
    if (/\bSTD500_CALCULATION_LOAD_SOURCE_AMBIGUOUS\b/.test(code))
        return 'У источника несколько подходящих расчётных маршрутов.'
    if (/\bSTD500_CALCULATION_ROUTE_CHANGED\b/.test(code))
        return 'Исходный или текущий расчётный маршрут изменился. Повторите загрузку.'
    if (/\bSTD500_CALCULATION_ROUTE_BUSY\b/.test(code))
        return 'Расчётный маршрут занят другой операцией. Повторите попытку.'
    return 'Не удалось подготовить загрузку расчётного маршрута.'
}

/** Выбирает источник и передаёт подтверждённый расчётный состав в общий черновик. */
export function useCalculationRouteLoad({
    page,
    target,
    enabled,
    stageLoad,
}: {
    page: RoutesPageModel
    target: CalculationFulcrumTarget | undefined
    enabled: boolean
    stageLoad: (plan: CalculationRouteLoadPlan, target: CalculationFulcrumTarget) => boolean
}) {
    const {sessionId} = page
    const [selection, setSelection] = useState<LoadSelection | null>(null)
    const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
    const [busy, setBusy] = useState(false)
    const lock = useRef(false)
    const mounted = useRef(false)
    const active = selection?.sessionId === sessionId ? selection : null
    const isCurrent = () =>
        mounted.current && sessionId !== null && sessionId === useSessionStore.getState().sessionId
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    useRouteProtection(page.routeNavigation, false, busy, false, busy)

    const units = useQuery({
        queryKey: queryKeys.equipment.units,
        queryFn: getUnitList,
        select: (data) => parseEquipmentList(data, 'unit'),
        enabled: active?.kind === 'working' && !confirmation,
        retry: false,
    })
    const etalons = useQuery({
        queryKey: queryKeys.etalons,
        queryFn: etalonRouteRepository.list,
        enabled: active?.kind === 'etalon' && !confirmation,
        retry: false,
    })
    const query = active?.kind === 'etalon' ? etalons : units
    const options =
        active?.kind === 'etalon'
            ? (etalons.data ?? []).map(({etalonId, name}) => ({
                  value: String(etalonId),
                  label: name,
                  identifier: String(etalonId),
              }))
            : (units.data ?? [])
                  .filter(({kind}) => kind === 'unit')
                  .map(({sourceId, name, unitId}) => ({
                      value: sourceId,
                      label: name,
                      identifier: unitId,
                  }))
    const selected = options.find(({value}) => value === active?.id)
    const canPreview = !!(target && active && selected && !busy && !query.isFetching && enabled)

    function setOpen(open: boolean) {
        if (lock.current) return
        if (open && (!target || !enabled || !sessionId || !isCurrent())) return
        setConfirmation(null)
        setSelection(open && sessionId ? {sessionId, kind: 'working', id: ''} : null)
    }

    async function preview() {
        if (!canPreview || !active || !selected || !target || lock.current || !isCurrent()) return
        const id = Number(active.id)
        if (!Number.isSafeInteger(id) || id <= 0) return
        const source =
            active.kind === 'etalon'
                ? {kind: 'etalon' as const, etalonId: id}
                : {kind: 'working' as const, uid: id}
        lock.current = true
        setBusy(true)
        try {
            const plan = await previewCalculationRouteLoad(target, source, isCurrent)
            if (isCurrent()) setConfirmation({plan, target, phase: 'replace', name: selected.label})
        } catch (error) {
            if (isCurrent()) {
                const code = error instanceof Error ? error.message : ''
                toast.error(previewError(code))
                if (/\bSTD500_CALCULATION_ROUTE_CHANGED\b/.test(code)) await page.routes.refetch()
            }
        } finally {
            lock.current = false
            if (mounted.current) setBusy(false)
        }
    }

    function confirm() {
        if (!confirmation || !active || !enabled || !isCurrent() || lock.current) return
        if (confirmation.phase === 'replace' && confirmation.plan.outOfRangeFulcrums.length) {
            setConfirmation({...confirmation, phase: 'outside'})
            return
        }
        if (!stageLoad(confirmation.plan, confirmation.target)) {
            toast.error('Текущий расчётный маршрут изменился. Повторите загрузку.')
            setConfirmation(null)
            return
        }
        setOpen(false)
    }

    return {
        available: !!target,
        enabled,
        open: !!active,
        setOpen,
        busy,
        confirmation: active ? confirmation : null,
        kind: active?.kind ?? 'working',
        sourceId: active?.id ?? '',
        selectKind: (kind: SourceKind) => active && setSelection({...active, kind, id: ''}),
        selectSource: (id: string) => active && setSelection({...active, id}),
        query,
        options,
        canPreview,
        preview,
        confirm,
        decline: () => setConfirmation(null),
    }
}
