import {normalizeRouteFunctionDisplayName} from '../../../model/route-function-display-name'
import type {RouteItem} from '../../../model/types'
import {unwrap} from '../../../utils/utils'

export const std510Directions = ['Horz', 'Vert', 'Axial'] as const
export const std510Modes = ['Ordinary', 'Rounded'] as const
export const std510Units = ['Accel', 'Speed'] as const
export const std510Sizes = [8192, 16384] as const

export interface Std510FormFields {
    fulcrumNo: number
    direction: (typeof std510Directions)[number]
    mode: (typeof std510Modes)[number]
    units: (typeof std510Units)[number]
    upperFreq: number
    filterFreq: number
    size: (typeof std510Sizes)[number]
    synchronized: boolean
    customRouteName?: string | null
    comment: string
    warnLimit: number | null
    alarmLimit: number | null
}

/** Возвращает уставки Legacy по единицам измерения при добавлении функции. */
function std510DefaultLimits(units: Std510FormFields['units']) {
    return units === 'Accel' ? {warnLimit: 20, alarmLimit: 40} : {warnLimit: 3, alarmLimit: 5}
}

/** Начальные настройки для первой функции без существующего образца. */
export function newStd510FormFields(fulcrumNo: number): Std510FormFields {
    return {
        fulcrumNo,
        direction: 'Horz',
        mode: 'Ordinary',
        units: 'Accel',
        upperFreq: 1000,
        filterFreq: 0,
        size: 8192,
        synchronized: false,
        customRouteName: null,
        comment: '',
        ...std510DefaultLimits('Accel'),
    }
}

function readComment(body: Record<string, unknown>): string {
    if (typeof body.comment === 'string') return body.comment
    if (typeof body.frequencyComment === 'string') return body.frequencyComment
    const raw = typeof body.legacyComment === 'string' ? body.legacyComment : ''
    const start = raw.indexOf(';')
    const end = raw.indexOf('|', start + 1)
    return start < 0 ? '' : raw.slice(start + 1, end < 0 ? undefined : end)
}

/** Извлекает видимые поля функции, сохраняя прежние частоты и уставки. */
export function readStd510FormFields(item: RouteItem): Std510FormFields | null {
    const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
    const {fulcrumNo, direction, mode, units, upperFreq, filterFreq, size} = body
    if (
        typeof fulcrumNo !== 'number' ||
        !Number.isInteger(fulcrumNo) ||
        fulcrumNo < 1 ||
        (direction !== 'Horz' && direction !== 'Vert' && direction !== 'Axial') ||
        (mode !== 'Ordinary' && mode !== 'Rounded') ||
        (units !== 'Accel' && units !== 'Speed') ||
        typeof upperFreq !== 'number' ||
        typeof filterFreq !== 'number' ||
        (size !== 8192 && size !== 16384)
    )
        return null

    return {
        fulcrumNo,
        direction,
        mode,
        units,
        upperFreq,
        filterFreq,
        size,
        synchronized:
            typeof body.legacySynchField === 'number' && (body.legacySynchField & 15) === 1,
        customRouteName: normalizeRouteFunctionDisplayName(body.displayName),
        comment: readComment(body),
        warnLimit: typeof body.warnLimit === 'number' ? body.warnLimit : null,
        alarmLimit: typeof body.alarmLimit === 'number' ? body.alarmLimit : null,
    }
}

/** Возвращает допустимые частоты формы Legacy для выбранного режима и единиц. */
export function std510FrequencyChoices(
    mode: Std510FormFields['mode'],
    units: Std510FormFields['units'],
) {
    if (mode === 'Rounded') return {upper: [1000], lower: [20]}
    if (units === 'Speed') return {upper: [1000, 2000], lower: [0, 0.5, 5]}
    return {upper: [1000, 2000, 4000, 5000, 10000, 20000], lower: [0]}
}
