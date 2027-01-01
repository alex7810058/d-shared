import {
    useIsMutating,
    useMutation,
    useQueryClient,
    type Query,
    type QueryKey,
} from '@tanstack/react-query'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {getNatsErrorMessage, queryKeys} from '@/shared/api'

import {changeDiagnosisArchive, type ArchiveChange} from '../api/diagnosis-archive'
import type {DiagnosisRun} from '../model/diagnosis'

type Edit = {runs: DiagnosisRun[]; change: ArchiveChange; sessionId: symbol | null}

/** Обновляет список и открытый результат по ID, не запуская расчёт. */
export function useDiagnosisArchive(uid: number) {
    const client = useQueryClient()
    const sessionId = useSessionStore((state) => state.sessionId)
    const current = (id: symbol | null) => useSessionStore.getState().sessionId === id
    const filter = {mutationKey: queryKeys.home.updateDiagnosisArchive(uid), exact: true}
    const pending = useIsMutating(filter) > 0
    const mutation = useMutation({
        mutationKey: filter.mutationKey,
        retry: false,
        mutationFn: async ({runs, change, sessionId}: Edit) => {
            const saved = new Set<number>()
            for (const run of runs) {
                if (!current(sessionId)) break
                try {
                    if (!(await changeDiagnosisArchive(uid, run, change))) break
                    saved.add(run.id)
                } catch (error) {
                    if (current(sessionId))
                        toast.error('Не удалось изменить архив диагнозов', {
                            description: getNatsErrorMessage(error),
                        })
                    break
                }
            }
            return saved
        },
        onSuccess: async (saved, edit) => {
            try {
                await refreshArchive(saved, edit)
            } catch (error) {
                if (current(edit.sessionId))
                    toast.error('Не удалось обновить данные после изменения архива', {
                        description: getNatsErrorMessage(error),
                    })
            }
        },
    })
    async function refreshArchive(saved: Set<number>, {runs, change, sessionId}: Edit) {
        const first = runs[0]
        if (!first || !saved.size || !current(sessionId)) return
        const keys = queryKeys.home
        if (change.action !== 'comment') {
            // Прогноз тренда отправляет точки из кэша. До повторного чтения
            // оператор не должен получить ряд с прежним составом диагнозов.
            void client.resetQueries({queryKey: keys.trendHistoryForUnit(uid)})
            void client.resetQueries({queryKey: keys.trendDefectsForUnit(uid)})
        }
        const history = keys.diagnosisHistory(uid)
        await client.cancelQueries({queryKey: history})
        if (!current(sessionId)) return
        client.setQueryData<DiagnosisRun[]>(history, (rows) =>
            rows?.flatMap((row) => {
                if (!saved.has(row.id)) return [row]
                if (change.action === 'delete') return []
                if (change.action === 'comment')
                    return [{...row, comment: change.comment.trimEnd()}]
                return [{...row, active: change.active}]
            }),
        )
        if (change.action === 'delete') {
            const queryKey = keys.displayedDiagnosis(uid)
            const displayed = client.getQueryData<number>(queryKey)
            if (displayed !== undefined && saved.has(displayed)) {
                client.removeQueries({queryKey, exact: true})
            }
            client.setQueryData<{completedRun: DiagnosisRun | null}>(
                keys.diagnosisLaunch(uid),
                (state) =>
                    state?.completedRun && saved.has(state.completedRun.id)
                        ? {...state, completedRun: null}
                        : state,
            )
        }
        const refresh: QueryKey[] = [history]
        if (change.action !== 'delete') refresh.push(keys.diagnosisRun(uid, first.id))
        else {
            // Пока открыто подтверждение, карточка ещё наблюдает этот ключ.
            // Удаление самого ключа вызвало бы повторный запрос уже удалённого ID.
            const queryKey = keys.diagnosisRuns(uid)
            const deleted = {
                queryKey,
                predicate: (query: Query) => {
                    const id = query.queryKey[queryKey.length]
                    return typeof id === 'number' && saved.has(id)
                },
            }
            await client.cancelQueries(deleted)
            if (!current(sessionId)) return
            client.setQueriesData(deleted, () => null)
        }
        if (change.action !== 'activity') refresh.push(keys.latestDiagnosis(uid))
        if (change.action === 'delete')
            refresh.push(queryKeys.equipment.legacyTreeState(uid), keys.vibrationMeasurements(uid))
        await Promise.all(
            refresh.map(async (queryKey) => {
                // Первое чтение могло начаться до фиксации изменения в архиве.
                await client.cancelQueries({queryKey})
                if (current(sessionId))
                    await client.invalidateQueries({queryKey}, {throwOnError: true})
            }),
        )
    }
    async function apply(runs: DiagnosisRun[], change: ArchiveChange) {
        if (!current(sessionId) || client.isMutating(filter)) return null
        const saved = await mutation.mutateAsync({runs, change, sessionId})
        return current(sessionId) ? saved.size : null
    }
    async function applyOne(run: DiagnosisRun, change: ArchiveChange) {
        return (await apply([run], change)) === 1
    }
    return {
        pending,
        setActive: (run: DiagnosisRun, active: boolean) =>
            applyOne(run, {action: 'activity', active}),
        setComment: (run: DiagnosisRun, comment: string) =>
            applyOne(run, {action: 'comment', comment}),
        remove: (run: DiagnosisRun) => applyOne(run, {action: 'delete'}),
        removeMany: (runs: DiagnosisRun[]) => apply(runs, {action: 'delete'}),
    }
}
