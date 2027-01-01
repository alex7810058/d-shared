import {useEffect, useMemo, useRef, type MouseEvent} from 'react'

import {trendDefectOptions, trendParameterOptions} from '../utils/trends'
import type {useTrendsData} from './useTrendsData'
import type {useTrendsForm} from './useTrendsForm'

type TrendData = ReturnType<typeof useTrendsData>
type TrendForm = ReturnType<typeof useTrendsForm>

/** Собирает доступные ряды и управляет выбором опор и показателей. */
export function useTrendSelection(
    {history, defects, valid, query}: TrendData,
    {group, selectedSupports, setSelectedSupports, selected, setSelected}: TrendForm,
) {
    const supportAnchor = useRef<number | null>(null)
    const parameterAnchor = useRef<string | null>(null)
    const ready = valid && query.isSuccess

    const parameters = useMemo(() => trendParameterOptions(history ?? [], group), [history, group])
    const supports = [...new Set(parameters.map((row) => row.pointNo))]
    const defectOptions = useMemo(() => trendDefectOptions(defects ?? []), [defects])
    const options = useMemo(
        () =>
            group === 'Дефекты'
                ? defectOptions
                : parameters.filter((row) => selectedSupports.includes(row.pointNo)),
        [defectOptions, group, parameters, selectedSupports],
    )
    const chartSeries = useMemo(
        () =>
            selected
                .map((key) => options.find((option) => option.key === key))
                .filter((option) => option !== undefined),
        [options, selected],
    )
    useEffect(() => {
        if (!ready) return
        const availableSupports = new Set(parameters.map((row) => row.pointNo))
        const availableParameters = new Set(options.map((row) => row.key))
        setSelectedSupports((old) => {
            const next = old.filter((point) => group !== 'Дефекты' && availableSupports.has(point))
            return next.length === old.length ? old : next
        })
        setSelected((old) => {
            const next = old.filter((key) => availableParameters.has(key))
            return next.length === old.length ? old : next
        })
    }, [ready, parameters, options, group, setSelectedSupports, setSelected])
    function toggleSupport(point: number) {
        if (selectedSupports.includes(point)) {
            setSelectedSupports((old) => old.filter((value) => value !== point))
            const removed = new Set(
                parameters.filter((row) => row.pointNo === point).map((row) => row.key),
            )
            setSelected((old) => old.filter((key) => !removed.has(key)))
        } else {
            setSelectedSupports((old) => [...old, point])
        }
    }

    function resetSelection() {
        supportAnchor.current = null
        parameterAnchor.current = null
        setSelectedSupports([])
        setSelected([])
    }

    function selectSupport(point: number) {
        supportAnchor.current = point
        toggleSupport(point)
    }

    function selectSupportRange(event: MouseEvent, point: number) {
        if (!event.shiftKey || supportAnchor.current === null) return
        event.preventDefault()
        event.stopPropagation()
        const start = supports.indexOf(supportAnchor.current)
        const end = supports.indexOf(point)
        if (start < 0) return
        const range = supports.slice(Math.min(start, end), Math.max(start, end) + 1)
        setSelectedSupports((old) => [...new Set([...old, ...range])])
    }

    function setParameterChecked(key: string, checked: boolean | 'indeterminate') {
        parameterAnchor.current = key
        setSelected((old) => (checked ? [...old, key] : old.filter((item) => item !== key)))
    }

    function selectParameterRange(event: MouseEvent, key: string) {
        if (!event.shiftKey || parameterAnchor.current === null) return
        const start = options.findIndex((option) => option.key === parameterAnchor.current)
        const end = options.findIndex((option) => option.key === key)
        if (start < 0) return
        event.preventDefault()
        event.stopPropagation()
        const range = options
            .slice(Math.min(start, end), Math.max(start, end) + 1)
            .map((option) => option.key)
        setSelected((old) => [...new Set([...old, ...range])])
    }

    return {
        supports,
        options,
        hasDefectOptions: defectOptions.length > 0,
        chartSeries,
        toggleSupport,
        resetSelection,
        selectSupport,
        selectSupportRange,
        setParameterChecked,
        selectParameterRange,
    }
}
