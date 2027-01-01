import {useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {equipmentRepository} from '@/features/equipment-tree/api/equipment-repository'
import {queryKeys} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {
    std3300WorkingBase,
    Std3300WorkingBaseUncertainError,
    type Std3300WorkingBasePlan,
} from '../api/std3300-working-base'

/** Управляет выбором источника, подтверждением замены и проверкой неопределённой записи. */
export function useStd3300WorkingBase(
    route: MeasureRoute,
    page: RoutesPageModel,
    onActiveChange: (active: boolean) => void,
) {
    const client = useQueryClient()
    const recoveryKey = queryKeys.routesEditor.std3300WorkingBaseRecovery(route.uid, route.id)
    const [recovery, setRecovery] = useState(
        () => client.getQueryData<Std3300WorkingBasePlan>(recoveryKey) ?? null,
    )
    const [open, setOpen] = useState(!!recovery)
    const [busy, setBusy] = useState(false)
    const [sourceUid, setSourceUid] = useState('')
    const [sourceId, setSourceId] = useState('')
    const [plan, setPlan] = useState<Std3300WorkingBasePlan | null>(null)
    const [confirmed, setConfirmed] = useState(false)
    const [saved, setSaved] = useState<MeasureRoute | null>(null)
    const applied = useRef<MeasureRoute | null>(null)
    const lock = useRef(false)
    const session = useSessionStore((state) => state.sessionId)
    const current = () => !!session && useSessionStore.getState().sessionId === session
    const active = open || busy || !!recovery
    useEffect(() => {
        onActiveChange(active)
        return () => onActiveChange(false)
    }, [active, onActiveChange])
    useRouteProtection(page.routeNavigation, false, busy, false, busy, active)
    useEffect(() => {
        if (!saved || busy || applied.current === saved) return
        applied.current = saved
        page.acceptSaved(saved, null)
        void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
    }, [saved, busy, page, client, route.uid])
    const units = useQuery({
        queryKey: queryKeys.routesEditor.std3300WorkingBaseSources(route.uid),
        queryFn: () => equipmentRepository.getUnits(),
        enabled: open,
        retry: false,
    })
    const sources = useQuery({
        queryKey: queryKeys.routesEditor.list(Number(sourceUid) || null, false),
        queryFn: () => std3300WorkingBase.read(Number(sourceUid)),
        enabled: open && !!sourceUid,
        retry: false,
    })
    async function work(action: () => Promise<void>) {
        if (lock.current || !current()) return
        lock.current = true
        setBusy(true)
        try {
            await action()
        } catch (error) {
            if (current())
                toast.error(
                    error instanceof Error ? error.message : 'Не удалось загрузить маршрут.',
                )
        } finally {
            lock.current = false
            setBusy(false)
        }
    }
    async function savePlan(next: Std3300WorkingBasePlan, verifyOnly: boolean, accepted: boolean) {
        if (!verifyOnly && client.getQueryData(recoveryKey)) return
        try {
            const result = verifyOnly
                ? await std3300WorkingBase.verify(next)
                : await std3300WorkingBase.apply(next, accepted, current)
            if (!current()) return
            setRecovery(null)
            client.removeQueries({queryKey: recoveryKey, exact: true})
            setPlan(null)
            setOpen(false)
            setSaved(result)
            toast.success('Маршрут загружен.')
        } catch (error) {
            if (current() && error instanceof Std3300WorkingBaseUncertainError) {
                setRecovery(next)
                client.setQueryData(recoveryKey, next)
            }
            throw error
        }
    }
    return {
        open,
        busy,
        plan,
        confirmed,
        recovery,
        units,
        sources,
        sourceUid,
        sourceId,
        setOpen: (value: boolean) => {
            if (!busy && (!recovery || value)) {
                setOpen(value)
                if (!value) setPlan(null)
            }
        },
        selectUnit: (value: string) => {
            setSourceUid(value)
            setSourceId('')
            setPlan(null)
        },
        setSourceId,
        setConfirmed,
        prepare: () =>
            work(async () => {
                const next = await std3300WorkingBase.prepare(
                    route,
                    Number(sourceUid),
                    Number(sourceId),
                )
                if (current()) {
                    if (next.contract.outOfRangeSourceFulcrums.length) {
                        setPlan(next)
                        setConfirmed(false)
                    } else await savePlan(next, false, false)
                }
            }),
        back: () => setPlan(null),
        finish: (verifyOnly = false) =>
            work(async () => {
                const next = verifyOnly ? recovery : plan
                if (next) await savePlan(next, verifyOnly, confirmed)
            }),
    }
}
