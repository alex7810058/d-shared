import {useMemo} from 'react'

import {useSpectrumSectionChart} from '../../hooks/useSpectrumSectionChart'
import type {
    SpectrumAmplitudeBounds,
    SpectrumSectionCurve,
    SpectrumSectionPoint,
} from '../../model/spectrum-display'
import {formatSpectrumNumber} from '../../utils/spectrum-number'
import {getSpectrumSection, getSpectrumSectionAmplitudeBounds} from '../../utils/spectrum-section'

/** Показывает сечение кривых на частоте активного маркера нижнего графика. */
export function SpectrumSectionChart({
    frequency,
    curves,
    amplitudeLabel,
}: {
    frequency: number | undefined
    curves: readonly SpectrumSectionCurve[]
    amplitudeLabel: string
}) {
    const points = getSpectrumSection(frequency, curves)
    const amplitudeBounds = useMemo(() => getSpectrumSectionAmplitudeBounds(curves), [curves])
    if (frequency === undefined || points.length === 0) {
        return <p className="text-muted-foreground text-sm">Нет данных для сечения в герцах</p>
    }

    return (
        <div>
            <div className="text-muted-foreground flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-xs">
                <span>{amplitudeLabel}</span>
                <span className="text-foreground whitespace-nowrap tabular-nums">
                    {formatSpectrumNumber(frequency)} Гц
                </span>
            </div>
            <SectionPlot points={points} amplitudeBounds={amplitudeBounds} />
            <p className="text-muted-foreground text-xs">Опоры</p>
            <ul aria-label="Амплитуды сечения" className="sr-only">
                {points.map(({key, label, amplitude}) => (
                    <li key={key}>
                        {label} · {amplitude === null ? '—' : formatSpectrumNumber(amplitude)}
                    </li>
                ))}
            </ul>
        </div>
    )
}

function SectionPlot({
    points,
    amplitudeBounds,
}: {
    points: SpectrumSectionPoint[]
    amplitudeBounds: SpectrumAmplitudeBounds | undefined
}) {
    const container = useSpectrumSectionChart(points, amplitudeBounds)
    return <div ref={container} className="h-[155px] w-full" aria-hidden="true" />
}
