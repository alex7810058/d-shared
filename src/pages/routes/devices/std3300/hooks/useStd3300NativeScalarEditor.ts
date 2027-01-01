import {useQuery, useQueryClient} from '@tanstack/react-query'
import {useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {useRouteProtection, type RouteNavigation} from '../../../hooks/useRouteProtection'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {
    planStd3300NativeEdit,
    std3300NativeEditor,
    std3300NativeScalars,
    Std3300NativeStaleError,
    Std3300NativeUncertainError,
    type Std3300NativeChange,
    type Std3300NativePlan,
} from '../api/std3300-native-editor'

/** Загружает и сохраняет разрешённые параметры нативного скаляра СТД-3300 через V11. */
export function useStd3300NativeScalarEditor({
    route,
    item,
    routeNavigation,
    reason,
    allowLocalEdit,
    navigationSuspended,
}: {
    route: MeasureRoute
    item: RouteItem | null
    routeNavigation: RouteNavigation
    reason: string
    allowLocalEdit: boolean
    navigationSuspended: boolean
}) {
    const sessionId = useSessionStore((state) => state.sessionId)
    const queryClient = useQueryClient()
    const keys = queryKeys.routesEditor.std3300Native
    const routeKey = keys.route(route.uid, route.id)
    const recoveryKey = keys.recovery(route.uid, route.id)
    const [recovery, setRecovery] = useState(
        () => queryClient.getQueryData<Std3300NativePlan>(recoveryKey) ?? null,
    )
    const [busy, setBusy] = useState(false)
    const [dirty, setDirty] = useState(false)
    const [topologyActive, setTopologyActive] = useState(false)
    const [ordinal, setOrdinal] = useState<number>()
    const working = useRef(false)
    const capabilities = useQuery({
        queryKey: keys.capabilities,
        queryFn: std3300NativeEditor.capabilities,
        enabled: !!item && (!reason || allowLocalEdit),
        retry: false,
    })
    const detail = useQuery({
        queryKey: routeKey,
        queryFn: () => std3300NativeEditor.read(route),
        enabled: !!item && (!reason || allowLocalEdit) && capabilities.data === true,
        retry: false,
        refetchOnWindowFocus: false,
    })
    useRouteProtection(
        routeNavigation,
        dirty || topologyActive,
        busy || topologyActive,
        topologyActive,
        busy || topologyActive,
        !navigationSuspended,
    )

    const projections = item && detail.data ? std3300NativeScalars(detail.data, item.id) : []
    const scalar = projections.find((row) => row.ordinal === ordinal) ?? projections[0]
    const readStatus: 'failed' | 'unsupported' | 'unavailable' | null =
        capabilities.isError || detail.isError
            ? 'failed'
            : capabilities.data === false
              ? 'unsupported'
              : detail.isSuccess && !scalar
                ? 'unavailable'
                : null
    const busyReading =
        !!item && (!reason || allowLocalEdit) && (capabilities.isFetching || detail.isFetching)
    const formDisabled =
        busy ||
        busyReading ||
        !!recovery ||
        topologyActive ||
        ((!!reason || !!readStatus) && !allowLocalEdit)
    const canSave = dirty && !!scalar && !formDisabled && !reason

    async function write(change?: Std3300NativeChange) {
        if (working.current || !sessionId) return
        const currentSession = () => useSessionStore.getState().sessionId === sessionId
        const existing = queryClient.getQueryData<Std3300NativePlan>(recoveryKey)
        working.current = true
        setBusy(true)
        let plan: Std3300NativePlan | undefined
        try {
            if (change && item && detail.data && !existing && !reason)
                plan = planStd3300NativeEdit(detail.data, item.id, change)
            else if (!change) plan = existing
            if (!plan) return
            const saved = change
                ? await std3300NativeEditor.apply(plan)
                : await std3300NativeEditor.verify(plan)
            if (!currentSession()) return
            setDirty(false)
            setRecovery(null)
            queryClient.removeQueries({queryKey: recoveryKey, exact: true})
            queryClient.setQueryData(routeKey, saved)
            void queryClient.invalidateQueries({
                queryKey: keys.topologyRoute(route.uid, route.id),
            })
            void queryClient.invalidateQueries({
                queryKey: queryKeys.routesEditor.list(route.uid, false),
            })
            void queryClient.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
            toast.success('Параметры СТД-3300 сохранены и проверены.')
        } catch (error) {
            if (!currentSession()) return
            if (plan && error instanceof Std3300NativeUncertainError) {
                queryClient.setQueryData(recoveryKey, plan)
                setRecovery(plan)
            }
            if (error instanceof Std3300NativeStaleError) void detail.refetch()
            toast.error(
                !change
                    ? 'Пока не удалось подтвердить сохранение параметров СТД-3300.'
                    : error instanceof Error
                      ? error.message
                      : 'Не удалось сохранить параметры СТД-3300.',
            )
        } finally {
            working.current = false
            setBusy(false)
        }
    }

    return {
        projections,
        scalar,
        blockHash: detail.data?.items.find((row) => row.id === item?.id)
            ?.std3300ParameterBlockSha256,
        selectOrdinal: setOrdinal,
        readStatus,
        busy,
        busyReading,
        dirty,
        setDirty,
        topologyActive,
        setTopologyActive,
        topologyBlocked: busy || dirty || !!recovery || busyReading,
        reloadAfterTopologyChange: () => {
            void detail.refetch()
            setOrdinal(undefined)
        },
        retryRead: () => (capabilities.isError ? capabilities : detail).refetch(),
        formDisabled,
        canSave,
        hasRecovery: !!recovery,
        save: (change: Std3300NativeChange) => write(change),
        verify: () => write(),
    }
}
