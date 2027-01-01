import {useMutation} from '@tanstack/react-query'
import type {SubmitEvent} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {prognoseFailureDate} from '../api/forecast-dates'
import type {useForecastForDate} from './useForecastForDate'

type Archive = Pick<ReturnType<typeof useForecastForDate>, 'setActive' | 'updating'>

/** Запускает расчёт даты отказа и сбрасывает результат при изменении состава истории. */
export function useFailureForecast(uid: number, routeId: number, {setActive, updating}: Archive) {
    const {data, mutate, isPending, reset} = useMutation({
        mutationKey: queryKeys.forecasts.prognoseFailureDate(uid),
        mutationFn: () => prognoseFailureDate(uid, routeId),
        onSuccess: (result) => {
            if (!result.candidates.length) toast.warning(result.comment)
        },
        onError: () => toast.error('Не удалось рассчитать дату отказа'),
    })
    const pending = isPending || updating
    function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!pending) mutate()
    }
    const changeActivity: Archive['setActive'] = (record, active) => {
        reset()
        return setActive(record, active)
    }
    return {data, pending, submit, changeActivity}
}
