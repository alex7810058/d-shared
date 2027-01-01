import {useEffectEvent, useLayoutEffect, useRef, type KeyboardEvent, type RefObject} from 'react'

import {matchesSpectrumFunctionKey} from '../utils/utils'
import type {SpectrumMarkers} from './useSpectrumMarkers'
import type {SpectrumScales} from './useSpectrumScales'

const upperMarkerSelector = '[aria-label="Маркер спектра"]'

/** Переводит частоты маркеров и масштаба и восстанавливает фокус после смены шкалы. */
export function useSpectrumRelativeScale(
    relativeFrequency: boolean,
    activeF0: number | undefined,
    markers: SpectrumMarkers,
    scales: SpectrumScales,
    container: RefObject<HTMLDivElement | null>,
) {
    const previousRelative = useRef(relativeFrequency)
    const lastValidF0 = useRef(activeF0)
    const restoreUpperFocus = useRef(false)
    const focusUpper = useEffectEvent(() =>
        container.current?.querySelector<HTMLElement>(upperMarkerSelector)?.focus(),
    )

    useLayoutEffect(() => {
        const f0 = activeF0 ?? lastValidF0.current
        lastValidF0.current = f0
        if (previousRelative.current === relativeFrequency) return
        if (f0 !== undefined) {
            const factor = relativeFrequency ? 1 / f0 : f0
            markers.rescale(factor)
            scales.rescale(factor)
        }
        if (restoreUpperFocus.current) focusUpper()
        restoreUpperFocus.current = false
        previousRelative.current = relativeFrequency
    }, [activeF0, relativeFrequency, markers, scales])

    return (event: KeyboardEvent<HTMLDivElement>) => {
        if (!matchesSpectrumFunctionKey(event, 'F7')) return
        const target = event.target
        restoreUpperFocus.current =
            target instanceof HTMLElement && target.matches(upperMarkerSelector)
    }
}
