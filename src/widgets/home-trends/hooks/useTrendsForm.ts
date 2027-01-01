import {formatISO, parseISO} from 'date-fns'
import {useEffect, useRef, useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import {
    readTrendPreferences,
    saveTrendPreferences,
    type TrendPreferences,
} from '../model/trend-preferences'

function dateString(date: Date | null) {
    return date ? formatISO(date, {representation: 'date'}) : null
}

/** Управляет настройками трендов и сохраняет их отдельно для текущего пользователя. */
export function useTrendsForm(userId: number | undefined) {
    const [saved] = useState(() => readTrendPreferences(userId))
    const persisted = useRef(saved)
    const warned = useRef(false)
    const [selectedSupports, setSelectedSupports] = useState(saved.selectedSupports)
    const [selected, setSelected] = useState(saved.selected)
    const [showSmoothed, setShowSmoothed] = useState(saved.showSmoothed)
    const [showForecast, setShowForecast] = useState(saved.showForecast)
    const {forecastDays} = saved
    const {control, setValue} = useForm<{
        start: Date | null
        end: Date | null
        group: TrendPreferences['group']
    }>({
        defaultValues: {
            start: saved.start ? parseISO(saved.start) : null,
            end: saved.end ? parseISO(saved.end) : null,
            group: saved.group,
        },
    })
    const [start, end, group] = useWatch({control, name: ['start', 'end', 'group']})

    useEffect(() => {
        if (userId === undefined) return
        const next = {
            start: dateString(start),
            end: dateString(end),
            group,
            showSmoothed,
            showForecast,
            forecastDays,
            selectedSupports,
            selected,
        }
        if (saveTrendPreferences(userId, next)) {
            persisted.current = next
            warned.current = false
        } else if (!warned.current && JSON.stringify(next) !== JSON.stringify(persisted.current)) {
            warned.current = true
            toast.warning(
                'Не удалось сохранить настройки трендов. Изменения действуют до перезапуска ДИЭС.',
            )
        }
    }, [
        userId,
        start,
        end,
        group,
        showSmoothed,
        showForecast,
        forecastDays,
        selectedSupports,
        selected,
    ])

    function setDate(field: 'start' | 'end', date: Date | undefined) {
        setValue(field, date ?? null)
    }

    return {
        control,
        start,
        end,
        group,
        showSmoothed,
        setShowSmoothed,
        showForecast,
        setShowForecast,
        forecastDays,
        setDate,
        selectedSupports,
        setSelectedSupports,
        selected,
        setSelected,
    }
}
