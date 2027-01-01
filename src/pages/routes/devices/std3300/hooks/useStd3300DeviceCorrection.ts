import {useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {
    std3300DeviceCorrection,
    Std3300CorrectionUncertainError,
} from '../api/std3300-device-correction'
import type {Std3300CorrectionPlan} from '../model/std3300-device-correction'

/** Управляет подтверждением коррекции и восстановлением после потери ответа. */
export function useStd3300DeviceCorrection(
    route: MeasureRoute,
    page: RoutesPageModel,
    onActiveChange: (active: boolean) => void,
) {
    const client = useQueryClient()
    const key = queryKeys.routesEditor.std3300CorrectionRecovery(route.uid, route.id)
    const [recovery, setRecovery] = useState(
        () => client.getQueryData<Std3300CorrectionPlan>(key) ?? null,
    )
    const [plan, setPlan] = useState<Std3300CorrectionPlan | null>(null)
    const [busy, setBusy] = useState(false)
    const [saved, setSaved] = useState<MeasureRoute | null>(null)
    const accepted = useRef<MeasureRoute | null>(null)
    const lock = useRef(false)
    const session = useSessionStore((state) => state.sessionId)
    const current = () => !!session && useSessionStore.getState().sessionId === session
    const active = busy || !!plan || !!recovery
    useEffect(() => {
        onActiveChange(active)
        return () => onActiveChange(false)
    }, [active, onActiveChange])
    useRouteProtection(page.routeNavigation, !!plan, busy, !!plan, busy, active)
    useEffect(() => {
        if (!saved || busy || accepted.current === saved) return
        accepted.current = saved
        page.acceptSaved(saved, null)
        void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
    }, [saved, busy, page, client, route.uid])
    async function work(action: () => Promise<void>) {
        if (lock.current || !current()) return
        lock.current = true
        setBusy(true)
        try {
            await action()
        } catch (error) {
            if (current())
                toast.error(
                    error instanceof Error ? error.message : 'Не удалось выполнить коррекцию.',
                )
        } finally {
            lock.current = false
            setBusy(false)
        }
    }
    return {
        active,
        busy,
        plan,
        recovery,
        prepare: () =>
            work(async () => {
                if (client.getQueryData(key)) return
                const next = await std3300DeviceCorrection.prepare(route)
                if (current()) setPlan(next)
            }),
        cancel: () => {
            if (!busy) setPlan(null)
        },
        finish: (verifyOnly = false) =>
            work(async () => {
                const candidate = verifyOnly ? recovery : plan
                if (!candidate || (!verifyOnly && client.getQueryData(key))) return
                try {
                    const result = verifyOnly
                        ? await std3300DeviceCorrection.verify(candidate)
                        : await std3300DeviceCorrection.apply(candidate, current)
                    if (!current()) return
                    setPlan(null)
                    setRecovery(null)
                    client.removeQueries({queryKey: key, exact: true})
                    setSaved(result)
                    toast.success('Маршрут приведён к СТД-3300.')
                } catch (error) {
                    if (current() && error instanceof Std3300CorrectionUncertainError) {
                        setPlan(null)
                        setRecovery(candidate)
                        client.setQueryData(key, candidate)
                    }
                    throw error
                }
            }),
    }
}
