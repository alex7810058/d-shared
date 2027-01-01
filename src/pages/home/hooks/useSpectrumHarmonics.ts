import {useMemo} from 'react'

import {type SpectraEntry, getSpectrumRotationFrequencyHz} from '@/features/measurement-selection'

import type {SpectrumHarmonicsMode} from '../model/spectrum-display'
import {buildHarmonicLines} from '../utils/spectrum-harmonic-lines'
import {useBearingHarmonicsConfiguration} from './useBearingHarmonicsConfiguration'

/** Загружает параметры текущей опоры и подготавливает линии выбранных гармоник. */
export function useSpectrumHarmonics(
    mode: SpectrumHarmonicsMode,
    entry: SpectraEntry | undefined,
    marker: number,
    relativeFrequency: boolean,
) {
    const f0 = entry && getSpectrumRotationFrequencyHz(entry)
    const uid = entry?.uid ?? 0
    const enabled = mode === 'bearing' && entry?.source === 'savedMeasurements' && f0 !== undefined
    const config = useBearingHarmonicsConfiguration(uid, enabled)
    const activeMarker = mode === 'marker' ? marker : 0
    const lines = useMemo(
        () =>
            buildHarmonicLines(
                mode,
                activeMarker,
                f0,
                relativeFrequency,
                enabled && !config.isFetching && !config.isError ? config.data : undefined,
                entry?.sourcePointNo,
            ),
        [
            mode,
            activeMarker,
            f0,
            relativeFrequency,
            enabled,
            config.data,
            config.isFetching,
            config.isError,
            entry?.sourcePointNo,
        ],
    )
    const status =
        mode !== 'bearing'
            ? undefined
            : !enabled
              ? 'Гармоники подшипника доступны для сохранённого спектра с F₀'
              : config.isFetching
                ? 'Загрузка параметров подшипника…'
                : !config.isError && lines.length === 0
                  ? 'Для опоры нет данных для расчёта гармоник подшипника'
                  : undefined
    return {lines, status}
}
