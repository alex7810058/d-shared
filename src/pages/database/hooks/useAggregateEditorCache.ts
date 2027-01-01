import {useQueryClient} from '@tanstack/react-query'
import {useEffect, useEffectEvent, useRef} from 'react'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import type {loadStandardDraft} from '../api/standard-draft'
import {sameConfiguration} from '../utils/configuration'
import type {useAggregateEditorDraft} from './useAggregateEditorDraft'

/** Обновляет кэш по результату записи и применяет фоновые чтения только к чистой форме. */
export function useAggregateEditorCache(
    state: ReturnType<typeof useAggregateEditorDraft>,
    suspended: boolean,
    standardNodeId: string | undefined,
    onRefresh: () => void,
) {
    const {original, editorSessionId, dirty, uncertain, resetDraft, setUncertain} = state
    const client = useQueryClient()
    const pendingRefresh = useRef(false)
    const isCurrentSession = () => useSessionStore.getState().sessionId === editorSessionId
    // Фоновое чтение может завершиться после начала правки. Синхронизируем
    // форму только при поступлении новой версии из кэша, а не при каждом вводе.
    const acceptRefresh = useEffectEvent(() => {
        if (suspended || uncertain || !isCurrentSession()) return
        // До «Применить» ввод есть только во вложенной форме. После закрытия
        // сверим последнее чтение с уже обновлённым черновиком агрегата.
        if (state.nestedOpen || (standardNodeId && (dirty || state.schemes.pending))) {
            pendingRefresh.current = true
            return
        }
        if (standardNodeId) {
            const saved = client.getQueryData<Awaited<ReturnType<typeof loadStandardDraft>>>(
                queryKeys.database.standard(standardNodeId),
            )
            if (
                !saved ||
                !state.standardDetails ||
                saved.details.revision <= state.standardDetails.revision
            )
                return
            state.setStandardDetails(saved.details)
            state.schemes.commit(saved.images)
            resetDraft(saved.draft)
            onRefresh()
            return
        }
        const rows = client.getQueryData(queryKeys.database.aggregate(original.id))
        if (!rows) return
        const incoming = aggregateDraftApi.parse(rows, original.id)
        if (sameConfiguration(incoming, original)) return
        if (dirty) {
            if (state.acceptProperties(incoming)) return
            setUncertain(true)
            return
        }
        resetDraft(incoming)
        onRefresh()
    })
    useEffect(() => {
        if (state.nestedOpen || !pendingRefresh.current) return
        pendingRefresh.current = false
        acceptRefresh()
    }, [state.nestedOpen, dirty, state.schemes.pending])
    useEffect(() => {
        if (suspended) return
        const cache = client.getQueryCache()
        const aggregate = cache.find({
            queryKey: standardNodeId
                ? queryKeys.database.standard(standardNodeId)
                : queryKeys.database.aggregate(original.id),
        })
        if (!aggregate) return
        return cache.subscribe((event) => {
            if (
                event.type === 'updated' &&
                event.query === aggregate &&
                event.action.type === 'success' &&
                !event.action.manual
            )
                acceptRefresh()
        })
    }, [client, original.id, standardNodeId, suspended])
    return async (rows: unknown[] | undefined, renumbered = false, blockRenamed = false) => {
        await Promise.all([
            client.cancelQueries({queryKey: queryKeys.equipment.units}),
            client.cancelQueries({queryKey: queryKeys.database.aggregate(original.id)}),
        ])
        if (!isCurrentSession()) return
        client.setQueryData(queryKeys.database.aggregate(original.id), rows)
        client.setQueryData<unknown[]>(queryKeys.equipment.units, (previous) =>
            previous?.map((row) =>
                row && typeof row === 'object' && 'id' in row && row.id === original.id
                    ? (rows?.[0] ?? row)
                    : row,
            ),
        )
        if (renumbered || blockRenamed) {
            const {home} = queryKeys
            const id = original.id
            await Promise.all(
                [home.diagnosisRuns(id), home.diagnosisHistory(id), home.latestDiagnosis(id)].map(
                    (queryKey) => client.invalidateQueries({queryKey}),
                ),
            )
        }
        if (renumbered) {
            const {id, unitid} = original
            const {home, routesEditor, dataImport} = queryKeys
            const owners = typeof unitid === 'string' && unitid ? [id, unitid] : [id]
            const affected = [
                routesEditor.list(id, false),
                routesEditor.list(id, true),
                routesEditor.std500Fulcrums(id),
                routesEditor.std500WorkingBaseRoutes(id),
                routesEditor.creationAggregate(id),
                dataImport.routes(id),
                home.diagnosisRoute(id),
                ...owners.flatMap((owner) => [
                    home.acousticPeriodsForUnit(owner),
                    home.acousticRecordsForUnit(owner),
                    home.acousticSeriesForUnit(owner),
                ]),
            ]
            await Promise.all(affected.map((queryKey) => client.invalidateQueries({queryKey})))
        }
        await client.invalidateQueries({queryKey: queryKeys.home.aggregateScheme(original.id)})
        await client.invalidateQueries({
            queryKey: queryKeys.home.concreteConfiguration(original.id),
        })
        await client.invalidateQueries({
            queryKey: queryKeys.home.bearingHarmonicsConfiguration(original.id),
        })
    }
}
