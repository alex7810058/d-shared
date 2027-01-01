import {useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {EditorTarget} from '../../../model/editor-mutation'
import type {MeasureRoute} from '../../../model/types'
import {
    copyStd3300Scope,
    planStd3300Paste,
    Std3300PasteCollisionError,
    Std3300PasteUncertainError,
    std3300TreePasteRepository,
    type Std3300Clipboard,
    type Std3300PasteCollision,
    type Std3300PastePlan,
    type Std3300PasteTarget,
} from '../api/std3300-tree-paste'

/** Хранит снимок Copy и управляет подтверждением, вставкой и восстановлением результата. */
export function useStd3300Clipboard({
    route,
    page,
    reason,
    enabled,
    externalBlocked,
    onActiveChange,
}: {
    route: MeasureRoute
    page: RoutesPageModel
    reason: string
    enabled: boolean
    externalBlocked: boolean
    onActiveChange: (active: boolean) => void
}) {
    const client = useQueryClient()
    const keys = queryKeys.routesEditor
    const recoveryKey = keys.std3300PasteRecovery(route.uid, route.id)
    const [clipboard, setClipboard] = useState(
        () => client.getQueryData<Std3300Clipboard>(keys.std3300Clipboard) ?? null,
    )
    const [recovery, setRecovery] = useState(
        () => client.getQueryData<Std3300PastePlan>(recoveryKey) ?? null,
    )
    const [target, setTarget] = useState<Std3300PasteTarget | null>(null)
    const [chooseTarget, setChooseTarget] = useState(false)
    const [collision, setCollision] = useState(false)
    const [plan, setPlan] = useState<Std3300PastePlan | null>(null)
    const [busy, setBusy] = useState(false)
    const [completion, setCompletion] = useState<MeasureRoute | null>(null)
    const accepted = useRef<MeasureRoute | null>(null)
    const locked = useRef(false)
    const session = useSessionStore((state) => state.sessionId)
    const current = () => !!session && useSessionStore.getState().sessionId === session
    const active = enabled && (!!plan || !!recovery || chooseTarget || collision || busy)
    useEffect(() => {
        onActiveChange(active)
    }, [active, onActiveChange])
    useRouteProtection(
        page.routeNavigation,
        !!plan || collision,
        busy,
        !!plan || collision,
        busy,
        active,
    )
    useEffect(() => {
        if (busy || !completion || accepted.current === completion) return
        accepted.current = completion
        page.acceptSaved(completion, null)
        void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
    }, [busy, completion, page, client, route.uid])

    function prepare(destination: Std3300PasteTarget, decision?: Std3300PasteCollision) {
        if (!clipboard) return
        try {
            setPlan(planStd3300Paste(route, clipboard, destination, decision))
            setTarget(destination)
            setCollision(false)
            setChooseTarget(false)
        } catch (error) {
            if (error instanceof Std3300PasteCollisionError) {
                setTarget(destination)
                setCollision(true)
                setChooseTarget(false)
            } else
                toast.error(
                    error instanceof Error ? error.message : 'Не удалось подготовить вставку.',
                )
        }
    }
    async function finish(verifyOnly = false) {
        const candidate = verifyOnly ? recovery : plan
        if (
            !candidate ||
            locked.current ||
            !current() ||
            (!verifyOnly && (reason || client.getQueryData(recoveryKey)))
        )
            return
        locked.current = true
        setBusy(true)
        try {
            const saved = verifyOnly
                ? await std3300TreePasteRepository.reconcile(candidate)
                : await std3300TreePasteRepository.apply(candidate, current)
            if (!current()) return
            setPlan(null)
            setRecovery(null)
            client.removeQueries({queryKey: recoveryKey, exact: true})
            setCompletion(saved)
            toast.success('Группа вставлена.')
        } catch (error) {
            if (!current()) return
            if (error instanceof Std3300PasteUncertainError) {
                setPlan(null)
                setRecovery(candidate)
                client.setQueryData(recoveryKey, candidate)
            }
            toast.error(error instanceof Error ? error.message : 'Не удалось вставить функции.')
        } finally {
            locked.current = false
            setBusy(false)
        }
    }
    return {
        active,
        busy,
        plan,
        recovery,
        clipboardKind: clipboard?.kind,
        chooseTarget,
        collision,
        command: (action: 'copy' | 'paste', selection: EditorTarget) => {
            if (!enabled || reason || externalBlocked || busy || active) return
            if (
                action === 'copy' &&
                (selection.kind === 'fulcrum' || selection.kind === 'direction')
            ) {
                try {
                    const value = copyStd3300Scope(route, selection)
                    setClipboard(value)
                    client.setQueryData(keys.std3300Clipboard, value)
                    toast.success('Группа функций скопирована.')
                } catch (error) {
                    toast.error(
                        error instanceof Error ? error.message : 'Не удалось скопировать группу.',
                    )
                }
            } else if (action === 'paste' && clipboard) {
                if (selection.kind === 'route') setChooseTarget(true)
                else if (selection.kind === clipboard.kind) prepare(selection as Std3300PasteTarget)
            }
        },
        pasteToTarget: (fulcrumNo: number, direction: 'Vert' | 'Horz' | 'Axial') =>
            clipboard &&
            prepare({
                kind: clipboard.kind,
                fulcrumNo,
                ...(clipboard.kind === 'direction' ? {direction} : {}),
            }),
        resolveCollision: (decision: Std3300PasteCollision) => target && prepare(target, decision),
        cancel: () => {
            if (!busy) {
                setChooseTarget(false)
                setCollision(false)
                setPlan(null)
            }
        },
        confirm: () => finish(),
        verify: () => finish(true),
    }
}
