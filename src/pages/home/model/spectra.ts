export type SpectrumSeries = {
    axisUnit: 'Hz' | 'ms' | 'sample'
    origin: number
    step: number
    amplitudes: Float32Array
}

/** Исходная запись и параметры расчёта показателей активной кривой. */
export type SpectrumStatisticsInput = {
    source?: SpectrumSeries
    units: number
    upperFrequency: number
    cycleMs?: number
}

export type SpectrumFrequencyRange = {start: number; end: number}

export type SignalGroupShortcuts = {switchChart: boolean; selectCurve: boolean}

/** Дополнительный сигнал с собственной временной сеткой и цветом. */
export type SignalCurve = {key: string; color: string; series: SpectrumSeries}
