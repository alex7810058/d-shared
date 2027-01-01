import {useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

import {useArchiveEditor, useDiagnosisHistory} from '@/entities/diagnosis'
import {queryKeys} from '@/shared/api'

import {diagnosisRepository} from '../api/diagnosis-repository'
import type {Diagnosis, DiagnosisRun} from '../model/diagnosis'
import {filterDiagnosisBlocks, type DefectFilter, type DefectSort} from '../utils/utils'

function useLatestDiagnosisDetails(
    uid: number,
    latest: Diagnosis | null | undefined,
    enabled: boolean,
) {
    const run = latest?.runId && latest.date ? {id: latest.runId, date: latest.date} : null
    const active = enabled && run !== null
    const details = useQuery({
        queryKey: queryKeys.home.diagnosisRun(uid, run?.id ?? null),
        queryFn: () => diagnosisRepository.getById(uid, run!),
        enabled: active,
        retry: false,
    })
    return {
        data: details.data ?? latest,
        detailsPending: active && details.isPending,
        detailsBusy: active && details.fetchStatus !== 'idle',
        detailsError: active && details.isError,
        retryDetails: details.refetch,
    }
}

/** Панели сравнения не меняют диагноз для открытия отчёта из каталога. */
function useDisplayedDiagnosis(uid: number, displayedId: number | undefined, comparison: boolean) {
    const client = useQueryClient()
    useEffect(() => {
        if (comparison) return
        const queryKey = queryKeys.home.displayedDiagnosis(uid)
        if (displayedId !== undefined) client.setQueryData(queryKey, displayedId)
        else if (client.getQueryData(queryKey) !== undefined) {
            client.removeQueries({queryKey, exact: true})
        }
    }, [client, uid, comparison, displayedId])
}

/** Управляет выбором и чтением сохранённого диагноза выбранного агрегата. */
export function useDiagnosis(
    uid: number,
    run?: DiagnosisRun,
    initialRun?: DiagnosisRun,
    revision = 0,
) {
    const [filter, setFilter] = useState<DefectFilter>('identified')
    const [sort, setSort] = useState<DefectSort>('default')
    const [search, setSearch] = useState('')
    const [selection, setSelection] = useState(() => ({
        revision,
        selected: run ?? initialRun ?? null,
        open: false,
    }))
    const {open, selected} = selection
    // Завершение записи комментария или удаления может прийти уже после нового расчёта.
    function choose(next: DiagnosisRun | null) {
        setSelection((current) =>
            current.revision === revision
                ? {revision, selected: next, open: next === null && current.open}
                : current,
        )
    }
    // При новом расчёте открываем его результат, сохраняя смонтированные редакторы схемы.
    if (selection.revision !== revision) {
        setSelection({revision, selected: run ?? initialRun ?? null, open: false})
        setFilter('identified')
        setSort('default')
        setSearch('')
    }
    useDisplayedDiagnosis(uid, selected?.id, Boolean(run))
    const latest = useQuery({
        queryKey: queryKeys.home.latestDiagnosis(uid),
        queryFn: () => diagnosisRepository.getLatest(uid),
        enabled: !run,
        retry: false,
    })
    const history = useDiagnosisHistory(uid, {enabled: !run, retry: false})
    const editor = useArchiveEditor(uid, history.data ?? [], (id) => {
        if (selected?.id === id) choose(null)
    })
    const measurements = useQuery({
        queryKey: queryKeys.home.vibrationMeasurements(uid),
        queryFn: () => diagnosisRepository.getVibrationMeasurements(uid),
        enabled: !run,
        retry: false,
    })
    const chosen = useQuery({
        queryKey: queryKeys.home.diagnosisRun(uid, selected?.id ?? null),
        queryFn: () => diagnosisRepository.getById(uid, selected!),
        enabled: selected !== null,
        retry: false,
    })
    const latestDetails = useLatestDiagnosisDetails(uid, latest.data, selected === null)
    const query = selected ? chosen : latest
    const data = selected ? chosen.data : latestDetails.data
    useEffect(() => {
        if (data?.schemeReadingsUnavailable)
            toast.error('Не удалось загрузить показания опор из архива диагноза')
    }, [uid, data?.runId, data?.schemeReadingsUnavailable])
    const {detailsPending, detailsError, retryDetails} = latestDetails
    // При ошибке повторного чтения кэш содержит предыдущие номера опор.
    const schemeData = query.isError || detailsError ? undefined : data
    // Если диагнозов ещё нет, у опоры можно запросить последние спектры.
    const schemeReady =
        query.isSuccess &&
        !detailsError &&
        query.fetchStatus === 'idle' &&
        !detailsPending &&
        !latestDetails.detailsBusy
    return {
        filter,
        setFilter,
        sort,
        setSort,
        search,
        setSearch,
        blocks: filterDiagnosisBlocks(
            data?.blocks ?? [],
            filter,
            search,
            sort,
            selected?.isForecast,
        ),
        data,
        schemeData,
        schemeReady,
        detailsPending,
        detailsError,
        information: detailsPending || detailsError ? [] : (data?.information ?? []),
        retryDetails,
        open,
        setOpen: (next: boolean) => {
            if (editor.pending) return
            editor.reset(next ? (selected ?? undefined) : undefined)
            setSelection((current) => ({...current, open: next}))
        },
        editor,
        selected,
        history,
        measurements,
        query,
        confirm: async () => {
            if (!editor.selected || !(await editor.save())) return
            choose(editor.selected)
        },
    }
}
