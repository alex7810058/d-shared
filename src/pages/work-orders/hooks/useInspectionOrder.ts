import {useQuery} from '@tanstack/react-query'
import {formatISO} from 'date-fns'
import {useState} from 'react'
import type {DateRange} from 'react-day-picker'

import {queryKeys} from '@/shared/api'

import {getInspectionOrder} from '../api/inspection'

/** Запрашивает осмотры после выбора обеих границ периода. */
export function useInspectionOrder(placementId: number) {
    const [range, setRange] = useState<DateRange | undefined>(() => {
        const today = new Date()
        return {from: today, to: today}
    })
    const from = range?.from ? formatISO(range.from, {representation: 'date'}) : ''
    const to = range?.to ? formatISO(range.to, {representation: 'date'}) : ''
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const period = {placementId, from, to, timeZone}
    const valid = !!from && !!to && from <= to
    const query = useQuery({
        queryKey: queryKeys.orders.inspection(placementId, from, to, timeZone),
        queryFn: () => getInspectionOrder(period),
        enabled: valid,
        staleTime: 0,
        retry: false,
    })
    return {range, setRange, period, valid, query}
}
