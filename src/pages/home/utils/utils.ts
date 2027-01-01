import type {SpectraEntry} from '@/features/measurement-selection'

import type {SpectrumSeries} from '../model/spectra'

/** Проверяет, что запись содержит отсчёты временного сигнала. */
export function isSignalVector(entry: SpectraEntry) {
    return entry.acsType === 2 && entry.recordKind === 'vector'
}

/** Возвращает новые записи, если весь добавляемый набор совместим для просмотра. */
export function getCompatibleAcousticAdditions(chosen: SpectraEntry[], candidates: SpectraEntry[]) {
    const chosenKeys = new Set(chosen.map(({key}) => key))
    const additions = candidates.filter(({key}) => !chosenKeys.has(key))
    const reference = chosen[0] ?? additions[0]
    if (!reference) return []
    const compatible = additions.every(
        (item) =>
            item.recordKind === 'vector' &&
            item.acsType === reference.acsType &&
            item.acsMode === reference.acsMode &&
            item.scale === reference.scale &&
            item.units === reference.units,
    )
    return compatible ? additions : []
}

/** Сопоставляет отсчёты с координатами оси X, пропуская недопустимые амплитуды. */
export function getSpectrumPoints({origin, step, amplitudes}: SpectrumSeries) {
    return Array.from(amplitudes, (amplitude, index): [number, number | null] => [
        origin + index * step,
        Number.isFinite(amplitude) ? amplitude : null,
    ])
}

/** Проверяет положение на оси ряда с учётом погрешности вычисления координаты. */
export function isSpectrumCoordinateInRange(coordinate: number, start: number, end: number) {
    const tolerance = Number.EPSILON * Math.max(1, Math.abs(start), Math.abs(end)) * 4
    return coordinate >= start - tolerance && coordinate <= end + tolerance
}

/** Проецирует частотный участок на отсчёты кривой, охватывающие его пересечение с рядом. */
export function getSpectrumDetailIndices(
    {start, end}: {start: number; end: number},
    origin: number,
    step: number,
    last: number,
) {
    if (last < 1 || end <= start) return
    const startHz = Math.max(start, origin)
    const endHz = Math.min(end, origin + last * step)
    if (startHz >= endHz) return

    function indexAt(frequency: number) {
        const index = (frequency - origin) / step
        const nearest = Math.round(index)
        const sample = origin + nearest * step
        return isSpectrumCoordinateInRange(frequency, sample, sample) ? nearest : index
    }

    return {start: Math.floor(indexAt(startHz)), end: Math.ceil(indexAt(endHz))}
}

/** Проверяет сочетание в окне спектров, действующее без модификаторов. */
export function matchesSpectrumFunctionKey(
    event: Pick<
        KeyboardEvent,
        'key' | 'defaultPrevented' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'
    >,
    key: 'F3' | 'F5' | 'F7',
) {
    return (
        event.key === key &&
        !event.defaultPrevented &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        !event.shiftKey
    )
}
