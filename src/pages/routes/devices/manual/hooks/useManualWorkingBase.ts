import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {parseEquipmentList} from '@/features/equipment-tree'
import {getUnitList, queryKeys, RequestContextChangedError} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {
    acceptCopyVerificationMismatch,
    RouteCopyVerificationMismatch,
} from '../../../utils/route-copy-verification'
import {
    manualWorkingBaseRepository,
    ManualWorkingBaseStaleError,
    ManualWorkingBaseUncertainError,
    type ManualWorkingBasePlan,
} from '../api/manual-working-base-repository'

type Selection = {
    sessionId: symbol
    scope: symbol
    sourceUid: string
    plan?: ManualWorkingBasePlan
    warnOutside?: boolean
}
type Attempt = {
    sessionId: symbol
    plan: ManualWorkingBasePlan
    phase: 'saving' | 'verify'
    token: symbol
}

/** Управляет выбором агрегата, двумя подтверждениями и проверкой сохранения. */
export function useManualWorkingBase(
    route: MeasureRoute,
    page: RoutesPageModel,
    enabled: boolean,
    openingScope: string,
    onSaved: (saved: MeasureRoute) => void,
) {
    const client = useQueryClient()
    const {sessionId} = page
    const scope = useMemo(() => Symbol(openingScope), [openingScope])
    const key = queryKeys.routesEditor.manualWorkingBaseRecovery(route.uid, route.id)
    const {data} = useQuery<Attempt | null>({queryKey: key, queryFn: skipToken, gcTime: Infinity})
    const attempt = data?.sessionId === sessionId ? data : null
    const [selection, setSelection] = useState<Selection | null>(null)
    const selected =
        selection?.sessionId === sessionId && selection.scope === scope ? selection : null
    const [working, setWorking] = useState(false)
    const lock = useRef(false)
    const context = useRef({mounted: false, enabled, scope})
    useLayoutEffect(() => {
        const lifecycle = context.current
        lifecycle.mounted = true
        return () => {
            lifecycle.mounted = false
        }
    }, [])
    useLayoutEffect(() => {
        context.current.enabled = enabled
        context.current.scope = scope
    }, [enabled, scope])
    const sameSession = () => !!sessionId && useSessionStore.getState().sessionId === sessionId
    const current = () =>
        context.current.mounted && context.current.scope === scope && sameSession()
    const canWrite = () => current() && context.current.enabled
    const open = !!selected
    const active = open || !!attempt
    const busy = working || attempt?.phase === 'saving'
    const recovery = attempt?.phase === 'verify'
    const units = useQuery({
        queryKey: queryKeys.equipment.units,
        queryFn: getUnitList,
        select: (data) => parseEquipmentList(data, 'unit'),
        enabled: !!selected && !selected.plan && !attempt,
        retry: false,
        refetchOnMount: 'always',
    })
    const sources = (units.data ?? []).filter(
        ({kind, sourceId}) => kind === 'unit' && Number(sourceId) !== route.uid,
    )
    useRouteProtection(page.routeNavigation, false, busy, false, false, active)

    async function work(operation: () => Promise<void>) {
        if (lock.current || !current()) return
        lock.current = true
        setWorking(true)
        try {
            await operation()
        } catch (error) {
            if (!current() || error instanceof RequestContextChangedError) return
            if (error instanceof ManualWorkingBaseStaleError) {
                if (selected) setSelection({...selected, plan: undefined, warnOutside: false})
                await page.routes.refetch()
            }
            if (current())
                toast.error(
                    error instanceof Error ? error.message : 'Не удалось загрузить маршрут.',
                )
        } finally {
            lock.current = false
            if (context.current.mounted) setWorking(false)
        }
    }

    async function prepare() {
        if (
            !selected ||
            units.isFetching ||
            !sources.some(({sourceId}) => sourceId === selected.sourceUid) ||
            !canWrite()
        )
            return
        await work(async () => {
            const plan = await manualWorkingBaseRepository.preview(
                route,
                Number(selected.sourceUid),
                canWrite,
            )
            if (canWrite()) setSelection({...selected, plan})
        })
    }

    async function finish(verifyOnly: boolean) {
        const existing = client.getQueryData<Attempt | null>(key)
        const pending = existing?.sessionId === sessionId ? existing : null
        const plan = verifyOnly ? pending?.plan : selected?.plan
        if (
            !sessionId ||
            !plan ||
            (verifyOnly ? pending?.phase !== 'verify' : pending || !canWrite())
        )
            return
        await work(async () => {
            const saving: Attempt = {sessionId, plan, phase: 'saving', token: Symbol()}
            client.setQueryData(key, saving)
            function settle(phase: 'verify' | null) {
                if (
                    !sameSession() ||
                    client.getQueryData<Attempt | null>(key)?.token !== saving.token
                )
                    return false
                client.setQueryData(key, phase ? {...saving, phase} : null)
                return true
            }
            try {
                const saved = verifyOnly
                    ? await manualWorkingBaseRepository.verify(plan, sameSession, true)
                    : await manualWorkingBaseRepository.apply(
                          plan,
                          !!selected?.warnOutside,
                          canWrite,
                          sameSession,
                      )
                if (!sameSession()) return
                const routeKey = queryKeys.routesEditor.list(saved.uid, false)
                await client.cancelQueries({queryKey: routeKey, exact: true})
                if (!settle(null)) return
                if (current()) {
                    setSelection(null)
                    onSaved(saved)
                    page.acceptSaved(saved, null)
                    toast.success('Маршрут загружен из рабочей базы.')
                } else {
                    void client.invalidateQueries({queryKey: routeKey})
                }
                void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(saved.uid)})
                void client.invalidateQueries({
                    queryKey: queryKeys.routesEditor.list(saved.uid, true),
                })
            } catch (error) {
                if (error instanceof RouteCopyVerificationMismatch) {
                    await acceptCopyVerificationMismatch(client, plan.base, error, sameSession)
                    if (settle(null) && current()) setSelection(null)
                    throw error
                }
                const requiresVerification =
                    verifyOnly || error instanceof ManualWorkingBaseUncertainError
                settle(requiresVerification ? 'verify' : null)
                if (requiresVerification && current()) setSelection(null)
                throw error
            }
        })
    }

    return {
        open,
        active,
        busy,
        pending: !!attempt,
        recovery,
        units,
        sources,
        sourceUid: selected?.sourceUid ?? '',
        plan: selected?.plan,
        warnOutside: !!selected?.warnOutside,
        verify: () => finish(true),
        setOpen: (value: boolean) => {
            if (value && sessionId && canWrite() && !busy && !attempt)
                setSelection({sessionId, scope, sourceUid: ''})
            else if (!value && !busy && !attempt) setSelection(null)
        },
        selectUnit: (sourceUid: string) => {
            if (selected && !busy) setSelection({...selected, sourceUid})
        },
        proceed: async () => {
            if (!selected?.plan) await prepare()
            else if (!selected.warnOutside && selected.plan.preview.outOfRangeFulcrums.length)
                setSelection({...selected, warnOutside: true})
            else await finish(false)
        },
    }
}
