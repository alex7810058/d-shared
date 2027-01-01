import type {EditorConfigFields} from '../../../model/editor-config'
import {
    hasDeviceCalculationProfile,
    type CalculationStandardFamily,
} from './calculation-standard-family'

export const calculationKinds = {Spectrum: 'Спектр', Signal: 'Сигнал', Scalar: 'Скаляр'}
export const spectrumModes = {Ordinary: 'Прямой', Rounded: 'Огибающая', Full: 'Полный'}
export const scalarModes = {
    RMS: 'СКЗ',
    Mean: 'Среднее',
    Range: 'Размах',
    Phase: 'Фаза',
    Excess: 'Эксцесс',
    PeakFactor: 'Пик-фактор',
    Peak: 'Пик',
    EnvLevel: 'Уровень огибающей',
    EnvPeak: 'Пик огибающей',
    Harmonic: 'Гармоники оборотной частоты',
    ClipCount: 'Число клипов',
    ClipEnergy: 'Энергия клипов',
}
export const motionUnits = {
    Accel: 'Ускорение (м/с²)',
    Speed: 'Скорость (мм/с)',
    mm: 'Перемещение (мм)',
    mkm: 'Перемещение (мкм)',
}
export const percentUnits = {
    AccelPercent: 'Ускорение (%)',
    SpeedPercent: 'Скорость (%)',
    ShiftPercent: 'Перемещение (%)',
}
export const calculationSizes = [200, 400, 800, 1600, 3200, 6400]
export const calculationEnvelopeFreqs = [200, 500, 1000] as const
export const calculationEnvelopeFilters = [6300, 8000, 10000] as const

const routeScalarNames: Record<string, string> = {
    RMS: 'Vibr',
    Rms: 'Vibr',
    Mean: 'Mean',
    Phase: 'Phase',
    Excess: 'Ex',
    PeakFactor: 'PeakFct',
    EnvLevel: 'DefL',
    EnvPeak: 'DefP',
    ClipCount: 'Клип.N',
    ClipEnergy: 'Клип.E',
}
const routeMotionUnits: Record<string, string> = {
    Accel: 'м/с2',
    Speed: 'мм/с',
    mm: 'мм',
    mkm: 'мкм',
}

/** Формирует имя выбранной функции из текущих значений формы по правилам CAcsMode::routeName. */
export function calculationFunctionRouteName(
    body: EditorConfigFields,
    family?: CalculationStandardFamily,
) {
    const type = body.inputKind === 'Spectrum' ? 'Сп' : body.inputKind === 'Signal' ? 'Си' : 'Ск'
    const mode = body.mode ?? ''
    const upper = body.upperFreq ?? 0
    const filter = body.filterFreq ?? 0
    switch (mode) {
        case 'Ordinary':
            return `${type}${upper}п`
        case 'Rounded':
            return `${type}${upper}о${Number(filter).toFixed(1)}`
        case 'Full':
            return `${type}${upper}пл`
        case 'Range':
        case 'Peak':
            return `${type}${mode}_${routeMotionUnits[body.units ?? ''] ?? ''}`
        case 'Harmonic':
            return `${type}Harm${body.harmonicNo ?? body.avgCount ?? 1}(${upper}_${Number(filter)
                .toFixed(0)
                .padStart(2, family === 'FALCON' ? ' ' : '0')})`
        default:
            return type + (routeScalarNames[mode] ?? '')
    }
}

/** Меняет тип или режим расчёта с зависимыми параметрами формы DiesSP. */
export function changeCalculationMode(
    body: EditorConfigFields,
    kind: string,
    mode: string,
): EditorConfigFields {
    const {warnLimit, alarmLimit, harmonicNo: _oldHarmonic, ...rest} = body
    const common = {...rest, inputKind: kind, mode, units: 'Accel'}
    if (kind === 'Scalar') {
        const roi = mode === 'Phase'
        if (roi)
            return {
                ...common,
                size: 1,
                upperFreq: 10,
                filterFreq: 50,
                avgCount: 1,
                harmonicNo: 1,
                units: 'PhaseDegree',
                frequencyBand: 'Low',
            }
        return {
            ...common,
            size: 1,
            upperFreq: 0,
            filterFreq: 0,
            avgCount: 1,
            frequencyBand: 'Low',
            units: ['RMS', 'Peak', 'Range'].includes(mode) ? 'Speed' : 'Accel',
            warnLimit: warnLimit ?? 10,
            alarmLimit: alarmLimit ?? 50,
        }
    }
    const sameKind = kind === body.inputKind
    return {
        ...common,
        upperFreq: mode === 'Rounded' ? 500 : 1000,
        filterFreq: mode === 'Rounded' ? 8000 : 0,
        frequencyBand: 'Low',
        size: kind === 'Signal' ? 8192 : sameKind ? (body.size ?? 800) : 800,
        avgCount: kind === 'Signal' ? 1 : sameKind ? (body.avgCount ?? 4) : 4,
    }
}

/** Извлекает редактируемую часть комментария из строки имени DiesSP. */
export function calculationComment(value: string | undefined) {
    if (!value) return ''
    const separator = value.indexOf(';')
    const text = separator < 0 ? value : value.slice(separator + 1)
    return text.split('|', 1)[0] ?? ''
}

/** Проверяет точные значения, введённые пользователем, до запроса на сохранение. */
export function validCalculationFields(
    body: EditorConfigFields,
    family: CalculationStandardFamily = 'STD500',
) {
    const scalar = body.inputKind === 'Scalar'
    const roi = scalar && body.mode === 'Phase'
    const manualAverages =
        body.inputKind === 'Spectrum' || (family !== 'STD500' && body.inputKind === 'Signal')
    if (scalar && !roi) return Number.isFinite(body.warnLimit) && Number.isFinite(body.alarmLimit)
    const maxLegacyInt = 2147483647
    if (
        hasDeviceCalculationProfile(family) &&
        (Number(body.upperFreq) > maxLegacyInt ||
            Number(body.filterFreq) > maxLegacyInt ||
            Number(body.size) > maxLegacyInt)
    )
        return false
    return (
        (family !== 'STD500' && roi
            ? Number.isFinite(body.upperFreq)
            : Number.isInteger(body.upperFreq)) &&
        (roi ? Number(body.upperFreq) >= 0 : Number(body.upperFreq) > 0) &&
        typeof body.filterFreq === 'number' &&
        Number.isFinite(body.filterFreq) &&
        body.filterFreq >= 0 &&
        (family === 'STD500' || roi || Number.isInteger(body.filterFreq)) &&
        (!roi || body.filterFreq >= Number(body.upperFreq)) &&
        (body.mode !== 'Rounded' || body.filterFreq > 0) &&
        Number.isInteger(body.size) &&
        Number(body.size) > 0 &&
        (roi
            ? Number.isInteger(body.harmonicNo) &&
              Number(body.harmonicNo) >= 1 &&
              Number(body.harmonicNo) <= 5
            : manualAverages
              ? Number.isInteger(body.avgCount) &&
                Number(body.avgCount) >= 1 &&
                Number(body.avgCount) <= 32767
              : [1, 2, 4, 8, 16].includes(Number(body.avgCount)))
    )
}

/** Передаёт нижнюю границу расчёта фазы в целых герцах по контракту DiesSP. */
export function calculationWireFields(body: EditorConfigFields) {
    if (body.inputKind !== 'Scalar' || body.mode !== 'Phase' || typeof body.upperFreq !== 'number')
        return body
    return {...body, upperFreq: Math.trunc(body.upperFreq)}
}

/** Объясняет ошибки серверной проверки и конфликт одновременной правки. */
export function calculationEditError(error: unknown) {
    const message = error instanceof Error ? error.message : ''
    if (/FUNCTION_CHANGED|UNIT_CHANGED|FUNCTION_NOT_FOUND|ROUTE_NOT_FOUND/.test(message))
        return 'Маршрут или функция изменились. Отмените правку, чтобы загрузить актуальный состав.'
    if (/COMMENT_TOO_LONG/.test(message))
        return 'Сократите комментарий. Полная строка с именем функции и уставками должна помещаться в 255 символов.'
    if (/HUB_UNAVAILABLE/.test(message))
        return 'Сервис расчёта недоступен. Повторите сохранение после восстановления связи.'
    if (/INVALID_PHASE/.test(message))
        return 'Проверьте границы расчёта оборотной частоты и номер гармоники.'
    if (/INVALID_LIMITS/.test(message)) return 'Проверьте верхнюю и нижнюю уставки.'
    if (/INVALID_MODE|INVALID_PARAMETERS|INVALID_FUNCTION/.test(message))
        return 'Проверьте тип, режим и числовые параметры расчётной функции.'
    if (/IDENTITY_CHANGED|LOCATION_MISMATCH/.test(message))
        return 'Изменилась привязка функции к опоре или направлению. Отмените правку и откройте функцию снова.'
    if (message.startsWith('Повторное чтение') || message.startsWith('Неожиданный ответ'))
        return message
    return 'Не удалось подтвердить сохранение. Отмените правку, чтобы перечитать маршрут.'
}
