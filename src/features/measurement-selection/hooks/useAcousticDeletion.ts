import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useCallback, type Dispatch, type SetStateAction} from 'react'

import {queryKeys} from '@/shared/api'

import {
    applyAcousticDelete,
    getAcousticDeleteCapabilities,
    previewAcousticDelete,
    type DeletePlan,
    type DeleteSelection,
} from '../api/acoustic-delete-repository'
import type {AcousticPeriod, AcousticSource, SpectraEntry} from '../model/spectra'
import {acousticPeriodKey} from '../utils/utils'

export type AcousticDeleteDraft = {selection: DeleteSelection; plan: DeletePlan}
export class AcousticDeleteUnavailableError extends Error {}
export type AcousticDeleteAction = {
    ready: boolean
    busy: boolean
    prepare: (keys: string[]) => Promise<AcousticDeleteDraft>
    apply: (draft: AcousticDeleteDraft) => Promise<void>
}
const options = {
    queryKey: queryKeys.home.acousticDeletionCapabilities,
    queryFn: getAcousticDeleteCapabilities,
    staleTime: 0,
}

/** Подготавливает и применяет удаление после явной проверки возможностей сервера. */
export function useAcousticDeletion(
    uid: number,
    unitId: string | undefined,
    source: AcousticSource,
    periods: AcousticPeriod[],
    measured: SpectraEntry[],
    setEntries: Dispatch<SetStateAction<SpectraEntry[]>>,
) {
    const client = useQueryClient()
    const capabilities = useQuery({...options, retry: false})
    const mutation = useMutation({
        mutationKey: queryKeys.home.deleteAcousticRecords,
        mutationFn: (draft: AcousticDeleteDraft) =>
            applyAcousticDelete(uid, draft.selection, draft.plan),
    })

    const prepare = useCallback(
        async (scope: DeleteSelection['scope'], keys: string[]) => {
            const fresh = await client.fetchQuery(options)
            if (!fresh[scope] || source !== 'savedMeasurements' || !unitId || keys.length === 0)
                throw Error('Удаление недоступно')
            const selected = new Set(keys)
            let selection: DeleteSelection
            if (scope === 'dates') {
                const items = periods.filter(
                    (period) =>
                        selected.has(acousticPeriodKey(period)) &&
                        period.source === 'savedMeasurements',
                )
                if (items.length !== selected.size) throw Error('Выбор изменился')
                selection = {scope, periods: items.map((item) => item.ts)}
            } else {
                const items = measured.filter(
                    (entry) => selected.has(entry.key) && entry.source === 'savedMeasurements',
                )
                if (items.length !== selected.size) throw Error('Выбор изменился')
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
        [client, measured, periods, source, uid, unitId],
    )

    async function apply(draft: AcousticDeleteDraft) {
        let fresh: Awaited<ReturnType<typeof getAcousticDeleteCapabilities>>
        try {
            fresh = await client.fetchQuery(options)
        } catch {
            throw new AcousticDeleteUnavailableError('Удаление недоступно')
        }
        if (!fresh[draft.selection.scope] || source !== 'savedMeasurements')
            throw new AcousticDeleteUnavailableError('Удаление недоступно')
        try {
            await mutation.mutateAsync(draft)
        } finally {
            // Ответ мог потеряться после записи; старые графики нельзя считать актуальными.
            setEntries((current) => current.filter((entry) => entry.uid !== uid))
            client.removeQueries({
                queryKey: queryKeys.home.acousticSeriesRoot,
                predicate: (query) =>
                    query.queryKey[2] === uid ||
                    (unitId !== undefined && query.queryKey[2] === unitId),
            })
            await Promise.all([
                client.invalidateQueries({queryKey: queryKeys.home.acousticPeriodsRoot}),
                client.invalidateQueries({queryKey: queryKeys.home.acousticRecordsRoot}),
            ])
        }
    }

    const action = (scope: DeleteSelection['scope']): AcousticDeleteAction => ({
        ready: source === 'savedMeasurements' && Boolean(capabilities.data?.[scope]),
        busy: mutation.isPending,
        prepare: (keys) => prepare(scope, keys),
        apply,
    })
    return {dates: action('dates'), records: action('records')}
}
