import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useCallback, useMemo, type Dispatch, type SetStateAction} from 'react'

import {useSessionStore} from '@/entities/session'
import {
    AcousticDeleteUnavailableError,
    type AcousticDeleteAction,
    type AcousticDeleteDraft,
} from '@/features/measurement-selection/hooks/useAcousticDeletion'
import type {DeleteSelection} from '@/features/measurement-selection/api/acoustic-delete-repository'
import type {AcousticSource} from '@/features/measurement-selection'

import {
    applyAcousticDelete,
    getAcousticDeleteCapabilities,
    previewAcousticDelete,
} from '../api/acoustic-delete-repository'
import {operationsQueryKeys} from '../api/operations-query-keys'
import {
    canonicalPeriodKey,
    type CanonicalAcousticPeriod,
    type OperationsSpectraEntry,
} from '../model/canonical-acoustics'

export function useOperationsAcousticDeletion(
    uid: number,
    unitId: string | undefined,
    source: AcousticSource,
    periods: CanonicalAcousticPeriod[],
    measured: OperationsSpectraEntry[],
    setEntries: Dispatch<SetStateAction<OperationsSpectraEntry[]>>,
) {
    const client = useQueryClient()
    const userId = useSessionStore((state) => state.user?.id)
    const options = useMemo(
        () =>
            ({
                queryKey: operationsQueryKeys.acousticDeletionCapabilities(userId),
                queryFn: getAcousticDeleteCapabilities,
                staleTime: 0,
            }) as const,
        [userId],
    )
    const capabilities = useQuery({...options, retry: false})
    const mutation = useMutation({
        mutationKey: operationsQueryKeys.deleteAcousticRecords,
        mutationFn: (draft: AcousticDeleteDraft) =>
            applyAcousticDelete(uid, draft.selection, draft.plan),
    })

    const prepare = useCallback(
        async (scope: DeleteSelection['scope'], keys: string[]) => {
            const fresh = await client.fetchQuery(options)
            if (!fresh[scope] || source !== 'savedMeasurements' || !unitId || keys.length === 0) {
                throw new Error('Удаление недоступно')
            }
            const selected = new Set(keys)
            let selection: DeleteSelection
            if (scope === 'dates') {
                const items = periods.filter(
                    (period) =>
                        selected.has(canonicalPeriodKey(period)) &&
                        period.source === 'savedMeasurements',
                )
                if (items.length !== selected.size) throw new Error('Выбор изменился')
                selection = {scope, periods: items.map((item) => item.ts)}
            } else {
                const items = measured.filter(
                    (entry) => selected.has(entry.key) && entry.source === 'savedMeasurements',
                )
                if (items.length !== selected.size) throw new Error('Выбор изменился')
                selection = {
                    scope,
                    records: items.map(({recordId, recordKind}) => ({
                        source: 'savedMeasurements',
                        recordKind,
                        recordId,
                    })),
                }
            }
            return {selection, plan: await previewAcousticDelete(uid, selection)}
        },
        [client, measured, options, periods, source, uid, unitId],
    )

    async function apply(draft: AcousticDeleteDraft) {
        let fresh: Awaited<ReturnType<typeof getAcousticDeleteCapabilities>>
        try {
            fresh = await client.fetchQuery(options)
        } catch {
            throw new AcousticDeleteUnavailableError('Удаление недоступно')
        }
        if (!fresh[draft.selection.scope] || source !== 'savedMeasurements') {
            throw new AcousticDeleteUnavailableError('Удаление недоступно')
        }
        try {
            await mutation.mutateAsync(draft)
        } catch (error) {
            client.removeQueries({queryKey: operationsQueryKeys.graphRoot})
            await client.invalidateQueries({queryKey: operationsQueryKeys.canonicalAcousticsRoot}).catch(
                () => undefined,
            )
            throw error
        }
        setEntries((current) => current.filter((entry) => entry.uid !== uid))
        client.removeQueries({queryKey: operationsQueryKeys.graphRoot})
        await client
            .invalidateQueries({queryKey: operationsQueryKeys.canonicalAcousticsRoot})
            .catch(() => undefined)
    }

    const action = (scope: DeleteSelection['scope']): AcousticDeleteAction => ({
        ready: source === 'savedMeasurements' && Boolean(capabilities.data?.[scope]),
        busy: mutation.isPending,
        prepare: (keys) => prepare(scope, keys),
        apply,
    })

    return {dates: action('dates'), records: action('records')}
}
