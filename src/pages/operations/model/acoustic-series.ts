/** Единица оси X ряда для графика расчётов. */
export type OperationsSeriesAxisUnit = 'Hz' | 'ms' | 's' | 'sample'

/** Массив амплитуд: Float32 для акустических рядов, Float64 для DSP-результатов. */
export type OperationsAmplitudeArray = Float32Array | Float64Array

/** Ряд для графика: ось и отсчёты амплитуды. */
export type OperationsSpectrumSeries = {
    axisUnit: OperationsSeriesAxisUnit
    origin: number
    step: number
    amplitudes: OperationsAmplitudeArray
}

/** Тип графика, который строит вкладка «Расчёты». */
export type OperationsGraphType = 'spectrum' | 'signal'
