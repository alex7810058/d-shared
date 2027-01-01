import type {DiagnosisParameter} from '../model/diagnosis'

type Indicator = {
    status: 'within' | 'exceeded' | 'unknown' | 'disabled'
    progress: number | null
    label: string
}

/** Сравнивает значение с ненулевыми уставками; заполнение соответствует Value / HiLimit в legacy. */
export function parameterIndicator(parameter: DiagnosisParameter): Indicator {
    const {value, low, high} = parameter
    if (parameter.enabled === false)
        return {
            status: 'disabled',
            progress: null,
            label:
                parameter.state === 'normal'
                    ? 'Параметр отключён, состояние: норма'
                    : 'Параметр отключён',
        }
    const lower = low !== null && Number.isFinite(low) && low !== 0 ? low : null
    const upper = high !== null && Number.isFinite(high) && high !== 0 ? high : null
    const missingValue = value === null || !Number.isFinite(value)
    if (missingValue || (lower === null && upper === null))
        return {
            status: 'unknown',
            progress: null,
            label: missingValue
                ? 'Значение параметра не определено'
                : 'Состояние параметра не определено',
        }
    const progress = upper === null ? null : Math.max(0, Math.min(1, value / upper))
    if (upper !== null && value > upper)
        return {
            status: 'exceeded',
            progress,
            label: 'Значение выше верхней уставки',
        }
    if (lower !== null && value < lower)
        return {
            status: 'exceeded',
            progress,
            label: 'Значение ниже нижней уставки',
        }
    return {
        status: 'within',
        progress,
        label: 'Значение в пределах уставок',
    }
}
