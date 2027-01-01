import {zodResolver} from '@hookform/resolvers/zod'
import {useMutation, useQuery} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'
import {z} from 'zod'

import {queryKeys} from '@/shared/api'

import {
    getForecastParameters,
    prognoseForValue,
    type ForecastParameter,
} from '../api/forecast-dates'
import {groupForecastParameters} from '../utils/utils'
import {useForecastArchive} from './useForecastArchive'

const schema = z.object({
    threshold: z
        .string()
        .trim()
        .regex(/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/)
        .transform((v) => Number(v.replace(',', '.')))
        .pipe(z.number().positive()),
})

/** Связывает выбор архивной записи, блока и дефекта с физическим параметром этой записи. */
export function useParameterForecast(
    uid: number,
    routeId: number,
    onReady: (ready: boolean) => void,
) {
    const {runs, history, selected, setSelectedId, diagnosis} = useForecastArchive(uid, routeId)
    const active = runs.filter((row) => row.active === true && row.diagnosticRouteId === routeId)
    const runId = active.find((row) => row.id === selected?.id)?.id ?? active[0]?.id
    useEffect(() => {
        setSelectedId(runId ?? null)
    }, [runId, setSelectedId])
    const parameters = useQuery({
        queryKey: queryKeys.forecasts.parameters(uid, routeId, runId ?? 0),
        enabled: !!runId,
        queryFn: () => getForecastParameters(uid, routeId, runId!),
        retry: false,
    })
    useEffect(() => {
        if (parameters.isError) toast.error('Не удалось получить параметры диагноза')
    }, [parameters.isError])
    const [defectIndex, chooseDefect] = useState(0)
    const [parameterIndex, chooseParameter] = useState(0)
    // При повторном диагнозе под тем же ID оба набора данных могли измениться.
    const refreshing = diagnosis.isFetching || parameters.isFetching
    const rows =
        refreshing || diagnosis.isError || parameters.isError ? [] : (parameters.data ?? [])
    const groups = groupForecastParameters(diagnosis.data?.blocks ?? [], rows)
    const items = groups[defectIndex]?.items ?? []
    const item = items[parameterIndex]
    const ready = !!item?.unit && selected?.id === runId && history.isSuccess
    useEffect(() => {
        onReady(ready)
        return () => onReady(false)
    }, [onReady, ready])
    const form = useForm({resolver: zodResolver(schema), defaultValues: {threshold: ''}})
    const calculation = useMutation({
        mutationKey: queryKeys.forecasts.prognoseForValue(uid),
        mutationFn: (input: {id: number; parameter: ForecastParameter; target: number}) =>
            prognoseForValue(uid, routeId, input.id, input.parameter, input.target),
        onSuccess: (result) => {
            if (result.status !== 'Predicted')
                toast.warning(result.comment || 'Не удалось определить дату')
        },
        onError: () => toast.error('Не удалось рассчитать дату достижения значения параметра'),
    })
    function changeParameter(index: number) {
        chooseParameter(index)
        form.resetField('threshold')
        calculation.reset()
    }
    function changeDefect(index: number) {
        chooseDefect(index)
        changeParameter(0)
    }
    function changeRun(id: number) {
        setSelectedId(id)
        changeDefect(0)
    }
    const submit = form.handleSubmit(
        ({threshold}) => {
            if (!runId || !item || !ready || calculation.isPending) return
            calculation.mutate({id: runId, parameter: item, target: threshold})
        },
        () => toast.warning('Введите положительное значение параметра'),
    )
    return {
        runId,
        active,
        changeRun,
        groups,
        defectIndex,
        changeDefect,
        items,
        parameterIndex,
        changeParameter,
        item,
        pending: calculation.isPending,
        loading:
            history.isPending ||
            refreshing ||
            (!!runId && (selected?.id !== runId || diagnosis.isPending || parameters.isPending)),
        error: history.isError || parameters.isError || diagnosis.isError,
        result:
            calculation.variables?.id === runId && calculation.variables?.parameter === item
                ? calculation.data
                : undefined,
        field: form.register('threshold', {onChange: calculation.reset}),
        submit,
    }
}
