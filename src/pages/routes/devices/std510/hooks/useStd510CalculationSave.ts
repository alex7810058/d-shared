import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {flushSync} from 'react-dom'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {upsertCalculationRoute} from '../../std500/utils/calculation-route-cache'
import {
    CalculationNamePreservationUnavailable,
    CalculationSaveUnconfirmed,
    saveStd510CalculationRoute,
} from '../api/std510-calculation-repository'
import type {CalculationDraft} from '../model/std510-calculation'

/** Сохраняет и публикует перечитанный маршрут в рамках текущего редактора и сессии. */
export function useStd510CalculationSave(
    page: RoutesPageModel,
    uid: number,
    base: CalculationDraft | undefined,
    onSaved: (saved: MeasureRoute) => void,
) {
    const client = useQueryClient()
    const [busy, setBusy] = useState(false)
    const [unconfirmed, setUnconfirmed] = useState(false)
    const writing = useRef(false)
    const mounted = useRef(false)
    const blocker = useRef(page.routeNavigation.blocker)
    useLayoutEffect(() => {
        blocker.current = page.routeNavigation.blocker
    }, [page.routeNavigation.blocker])
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    const sessionId = page.sessionId
    const isCurrent = () => mounted.current && useSessionStore.getState().sessionId === sessionId
    const mutation = useMutation({
        mutationKey: queryKeys.routesEditor.saveDiagnostic(uid),
        mutationFn: ({
            draft,
            base,
            checkPreviousSave,
        }: {
            draft: CalculationDraft
            base: CalculationDraft
            checkPreviousSave: boolean
        }) => saveStd510CalculationRoute(draft, base, isCurrent, checkPreviousSave),
        retry: false,
    })

    async function save(draft: CalculationDraft) {
        if (!base || writing.current || !isCurrent()) return
        writing.current = true
        setBusy(true)
        try {
            const saved = await mutation.mutateAsync({draft, base, checkPreviousSave: unconfirmed})
            if (!isCurrent()) return
            const key = queryKeys.routesEditor.list(uid, true)
            await client.cancelQueries({queryKey: key, exact: true}, {revert: false})
            if (!isCurrent()) return
            // Сначала убрать защиту закрытого черновика, затем открыть сохранённый маршрут.
            flushSync(() => {
                if (blocker.current.state === 'blocked') blocker.current.reset()
                setUnconfirmed(false)
                client.setQueryData<MeasureRoute[]>(key, (rows) =>
                    upsertCalculationRoute(rows, saved),
                )
                onSaved(saved)
            })
            void client.invalidateQueries({queryKey: queryKeys.home.diagnosisRoute(uid, null)})
            void client.invalidateQueries({queryKey: queryKeys.home.diagnosisRoute(uid, saved.id)})
            toast.success('Расчётный маршрут сохранён')
        } catch (error) {
            if (!isCurrent()) return
            if (error instanceof CalculationNamePreservationUnavailable) {
                toast.warning(error.message)
                return
            }
            if (error instanceof CalculationSaveUnconfirmed) setUnconfirmed(true)
            toast.error(
                error instanceof Error ? error.message : 'Не удалось сохранить расчётный маршрут',
            )
        } finally {
            writing.current = false
            if (isCurrent()) setBusy(false)
        }
    }

    return {busy, unconfirmed, save, resetRecovery: () => setUnconfirmed(false)}
}
