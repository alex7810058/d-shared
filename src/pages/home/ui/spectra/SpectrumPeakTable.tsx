import {useEffect, useRef} from 'react'

import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import {formatSpectrumNumber} from '../../utils/spectrum-number'
import type {SpectrumPeak} from '../../utils/spectrum-peak-analysis'

const peakFormat = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
})

function findMarkerPeak(peaks: SpectrumPeak[], frequencyHz: number | undefined) {
    if (frequencyHz === undefined) return undefined
    let closest: SpectrumPeak | undefined
    let distance = 0.001
    for (const peak of peaks) {
        const candidateDistance = Math.abs(peak.frequencyHz - frequencyHz)
        if (candidateDistance <= distance && (!closest || candidateDistance < distance)) {
            closest = peak
            distance = candidateDistance
        }
    }
    return closest
}

/** Показывает частоты, описания и строки под маркерами графиков. */
export function SpectrumPeakTable({
    peaks,
    leftMarkerHz,
    rightMarkerHz,
    activeMarkerSide,
}: {
    peaks: SpectrumPeak[]
    leftMarkerHz: number
    rightMarkerHz?: number
    activeMarkerSide: 'left' | 'right'
}) {
    const selectedRow = useRef<HTMLTableRowElement>(null)
    const leftPeak = findMarkerPeak(peaks, leftMarkerHz)
    const rightPeak = findMarkerPeak(peaks, rightMarkerHz)
    const activePeak = activeMarkerSide === 'left' ? leftPeak : rightPeak

    useEffect(() => {
        const row = selectedRow.current
        const tableViewport = row?.closest('[data-slot="table-container"]')
        if (!row || !(tableViewport instanceof HTMLElement)) return
        const viewport = tableViewport.getBoundingClientRect()
        const bounds = row.getBoundingClientRect()
        const headerHeight = row.closest('table')?.tHead?.offsetHeight ?? 0
        if (bounds.top < viewport.top + headerHeight) {
            tableViewport.scrollTop += bounds.top - viewport.top - headerHeight
        } else if (bounds.bottom > viewport.bottom) {
            tableViewport.scrollTop += bounds.bottom - viewport.bottom
        }
    }, [activePeak])

    return (
        <Table aria-label="Пики спектра" containerClassName="max-h-40 overflow-auto">
            <TableHeader className="bg-surface sticky top-0">
                <TableRow>
                    <TableHead scope="col" className="h-7 pr-3 pl-0">
                        Пик, Гц
                    </TableHead>
                    <TableHead scope="col" className="h-7 px-0">
                        Описание
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {peaks.map((peak) => {
                    const marker =
                        peak === leftPeak
                            ? 'Левый маркер'
                            : peak === rightPeak
                              ? 'Правый маркер'
                              : undefined
                    return (
                        <TableRow
                            key={peak.index}
                            ref={peak === activePeak ? selectedRow : undefined}
                            data-state={marker ? 'selected' : undefined}
                        >
                            <TableCell
                                className="py-1 pr-3 pl-0 tabular-nums"
                                title={`Отношение амплитуды к фону ${peakFormat.format(peak.relativeHeight)}`}
                            >
                                {marker && <span className="sr-only">{marker} </span>}
                                {formatSpectrumNumber(peak.frequencyHz)}
                            </TableCell>
                            <TableCell className="py-1 pr-0 pl-0 whitespace-normal">
                                {peak.description}
                            </TableCell>
                        </TableRow>
                    )
                })}
            </TableBody>
        </Table>
    )
}
