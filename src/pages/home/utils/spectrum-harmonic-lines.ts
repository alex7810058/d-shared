import type {BearingHarmonicsConfiguration} from '../api/bearing-harmonics-repository'
import type {SpectrumHarmonicLine, SpectrumHarmonicsMode} from '../model/spectrum-display'
import {bearingHarmonics, type BearingHarmonicKind} from './bearing-harmonics'

/** Возвращает дробные и целые гармоники основной частоты по правилам Legacy. */
function createSpectrumHarmonics(frequencyHz: number): SpectrumHarmonicLine[] {
    if (!Number.isFinite(frequencyHz) || frequencyHz <= 0) return []
    return [
        {frequencyHz: frequencyHz * 0.4, dashed: true},
        {frequencyHz: frequencyHz * 0.5, dashed: true},
        ...Array.from({length: 20}, (_, index) => ({
            frequencyHz: frequencyHz * (index + 1),
            dashed: index >= 10,
        })),
    ]
}

const colors: Record<BearingHarmonicKind, string> = {
    outer: '#c080c0',
    inner: '#0080c0',
    rollers: '#008000',
    separator: '#000000',
    journal: '#c080c0',
    thrust: '#0080c0',
}
const names: Record<BearingHarmonicKind, string> = {
    outer: 'н.о',
    inner: 'в.о',
    rollers: 'т.к',
    separator: 'сеп',
    journal: 'о.в',
    thrust: 'у.в',
}
const format = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2})

/** Вычисляет линии выбранного режима в герцах. */
export function buildHarmonicLines(
    mode: SpectrumHarmonicsMode,
    marker: number,
    f0: number | undefined,
    relativeFrequency: boolean,
    configuration?: BearingHarmonicsConfiguration,
    pointNo?: number,
): SpectrumHarmonicLine[] {
    if (mode === 'rotation') return createSpectrumHarmonics(f0 ?? 0)
    if (mode === 'marker')
        return createSpectrumHarmonics(marker * (relativeFrequency ? (f0 ?? 0) : 1))
    if (mode !== 'bearing' || !configuration || f0 === undefined || pointNo === undefined) return []
    return bearingHarmonics(configuration, pointNo, f0).flatMap(({kind, frequencyHz}) =>
        Array.from({length: kind === 'separator' ? 1 : 3}, (_, index) => {
            const multiple = index + 1
            const frequency = frequencyHz * multiple
            return {
                frequencyHz: frequency,
                dashed: true,
                color: colors[kind],
                label: `${kind === 'separator' ? '' : `${multiple} `}${names[kind]}\n${format.format(frequency)}`,
            }
        }),
    )
}
