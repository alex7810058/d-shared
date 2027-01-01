import {useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import type {MeasureRoute} from '../../../model/types'
import {
    std3300NativeEditor,
    Std3300NativeStaleError,
    Std3300NativeUncertainError,
} from '../api/std3300-native-editor'
import {
    nativeTopologyRepository,
    planNativeTopology,
    type NativeTopologyCommand,
    type NativeTopologyPlan,
} from '../api/std3300-native-topology'

/** Подготавливает, записывает и проверяет изменение состава нативных скаляров СТД-3300 через V12. */
export function useStd3300NativeTopology({
    route,
    itemId,
    ordinal,
    disabled,
    onActiveChange,
    onChanged,
}: {
    route: MeasureRoute
    itemId: number
    ordinal: number | undefined
    disabled: boolean
    onActiveChange: (value: boolean) => void
    onChanged: () => void
}) {
    const client = useQueryClient()
    const keys = queryKeys.routesEditor.std3300Native
    const recoveryKey = keys.topologyRecovery(route.uid, route.id)
    const session = useSessionStore((state) => state.sessionId)
    const [recovery, setRecovery] = useState(
        () => client.getQueryData<NativeTopologyPlan>(recoveryKey) ?? null,
    )
    const [plan, setPlan] = useState<NativeTopologyPlan | null>(null)
    const [adding, setAdding] = useState(false)
    const [busy, setBusy] = useState(false)
    const locked = useRef(false)
    const caps = useQuery({
        queryKey: keys.topologyCapabilities,
        queryFn: nativeTopologyRepository.capabilities,
        enabled: !!route.raw.deviceSnapshot,
        retry: false,
    })
    const detail = useQuery({
        queryKey: keys.topologyRoute(route.uid, route.id),
        queryFn: () => std3300NativeEditor.read(route, 12),
        enabled: caps.data === true,
        retry: false,
        refetchOnWindowFocus: false,
    })
    const point = detail.data?.items.find(({id}) => id === itemId)
    const flat =
        point?.measurementConfig.deviceType === 'STD3300' &&
        point.measurementConfig.inputKind === 'Signal'
    useEffect(() => {
        onActiveChange(busy || adding || !!plan || !!recovery)
        return () => onActiveChange(false)
    }, [busy, adding, plan, recovery, onActiveChange])
    const blocked = disabled || busy || !!recovery || detail.isFetching
    async function prepare(command: NativeTopologyCommand) {
        if (!detail.data || blocked) return
        try {
            setPlan(planNativeTopology(detail.data, itemId, command))
            setAdding(false)
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : 'Не удалось подготовить изменение.',
            )
        }
    }
    async function finish(verifyOnly = false) {
        const candidate = verifyOnly ? recovery : plan
        if (
            !candidate ||
            locked.current ||
            !session ||
            (!verifyOnly && client.getQueryData(recoveryKey))
        )
            return
        const current = () => useSessionStore.getState().sessionId === session
        locked.current = true
        setBusy(true)
        try {
            const saved = verifyOnly
                ? await nativeTopologyRepository.verify(candidate)
                : await nativeTopologyRepository.apply(candidate, current)
            if (!current()) return
            client.removeQueries({queryKey: recoveryKey, exact: true})
            client.setQueryData(keys.topologyRoute(route.uid, route.id), saved)
            setRecovery(null)
            setPlan(null)
            onChanged()
            void client.invalidateQueries({queryKey: queryKeys.routesEditor.list(route.uid, false)})
            void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
            toast.success('Состав параметров сохранён и проверен.')
        } catch (error) {
            if (!current()) return
            setPlan(null)
            if (error instanceof Std3300NativeUncertainError) {
                setRecovery(candidate)
                client.setQueryData(recoveryKey, candidate)
            }
            if (error instanceof Std3300NativeStaleError) void detail.refetch()
            toast.error(
                error instanceof Error ? error.message : 'Не удалось изменить состав параметров.',
            )
        } finally {
            locked.current = false
            setBusy(false)
        }
    }

    return {
        visible: !!route.raw.deviceSnapshot,
        unsupported: caps.data === false,
        loadFailed: caps.isError || detail.isError,
        unsupportedFormat: detail.isSuccess && !flat,
        showToolbar: flat,
        busy,
        canAdd: !blocked && !!point?.std3300SemanticScalarTopologyAddSupported,
        canRemove:
            !blocked &&
            ordinal !== undefined &&
            !!point?.std3300SemanticScalarTopologyRemoveSupported,
        adding,
        setAdding,
        hasRecovery: !!recovery,
        operation: plan?.command.operation,
        cancelPlan: () => setPlan(null),
        retryRead: () => (caps.isError ? caps : detail).refetch(),
        prepareAdd: (command: Extract<NativeTopologyCommand, {operation: 'Add'}>) =>
            prepare(command),
        prepareRemove: () => ordinal !== undefined && prepare({operation: 'Remove', ordinal}),
        confirm: () => finish(),
        verify: () => finish(true),
    }
}
