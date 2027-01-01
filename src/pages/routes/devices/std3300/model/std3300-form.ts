import {z} from 'zod'

import {normalizeRouteFunctionDisplayName} from '../../../model/route-function-display-name'
import type {ConfigKind, JsonObject, RouteItem} from '../../../model/types'
import {unwrap} from '../../../utils/utils'

export const std3300Directions = ['Horz', 'Vert', 'Axial'] as const
export const std3300Kinds = ['Signal', 'Scalar'] as const
export const std3300SignalModes = ['Ordinary', 'Rounded'] as const
export const std3300AmplitudeModes = [
    'WaveRms',
    'WavePeak',
    'WavePeakToPeak',
    'AbsoluteRms',
    'AbsolutePeak',
    'AbsolutePeakToPeak',
] as const
export const std3300ScalarModes = [
    ...std3300AmplitudeModes,
    'PeakFactor',
    'Excess',
    'Asymmetry',
    'Frequency',
    'Phase',
] as const
export const std3300ScalarUnits = ['Accel', 'Speed', 'Shift'] as const
export const std3300SignalUnits = [...std3300ScalarUnits, 'Mv', 'G'] as const
export const std3300Inputs = ['PlugAndPlay', ...std3300SignalUnits] as const
export const std3300ValueTypes = ['Rms', 'Peak', 'PeakToPeak'] as const
export const std3300Sync = ['Free', 'Falling', 'Rising'] as const
export const std3300UpperFreq = [500, 1000, 2000, 4000, 8000, 16000, 32000] as const
export const std3300LowerFreq = [0, 2, ...Array.from({length: 20}, (_, i) => (i + 1) * 5)]
export const std3300Sizes = [8192, 16384, 32768, 65536] as const
export const std3300Averages = [0, 1, 2, 4, 5, 10, 20, 40, 50, 100] as const

const modes = [...std3300SignalModes, ...std3300ScalarModes] as const
const units = [...std3300SignalUnits, 'Unknown'] as const
const wrappers = ['standard', 'special', 'rms'] as const
const nullableNumber = z.number().nullable()
const formSchema = z.object({
    fulcrumNo: z.int().min(1).max(1000),
    direction: z.enum(std3300Directions),
    inputKind: z.enum(std3300Kinds),
    mode: z.enum(modes),
    units: z.enum(units),
    upperFreq: nullableNumber,
    filterFreq: nullableNumber,
    size: nullableNumber,
    avgCount: z.number(),
    input: z.enum(std3300Inputs).nullable(),
    signalValueType: z.enum(std3300ValueTypes).nullable(),
    synchronization: z.enum(std3300Sync).nullable(),
    warnLimit: nullableNumber,
    alarmLimit: nullableNumber,
    frequencyComment: z.string(),
    customRouteName: z.string().nullable(),
    legacySynchField: nullableNumber,
})

export type Std3300FormFields = z.infer<typeof formSchema>
export type Std3300ScalarMode = (typeof std3300ScalarModes)[number]

/** Возвращает предупреждение и аварию по единицам измерения в Legacy. */
export function std3300DefaultLimits(units: Std3300FormFields['units']) {
    return units === 'Accel' ? {warnLimit: 20, alarmLimit: 40} : {warnLimit: 3, alarmLimit: 5}
}

/** Отделяет амплитудный скаляр от параметров формы волны, частоты и фазы. */
export function isStd3300Amplitude(mode: Std3300FormFields['mode']) {
    return std3300AmplitudeModes.some((value) => value === mode)
}

/** Определяет режимы, в которых Legacy скрывает обе частоты. */
export function hidesStd3300Frequencies(mode: Std3300FormFields['mode']) {
    return mode === 'Frequency' || mode === 'Phase'
}

/** Создаёт настройки прямого сигнала для ручного добавления. */
export function newStd3300FormFields(fulcrumNo: number): Std3300FormFields {
    return {
        fulcrumNo,
        direction: 'Horz',
        inputKind: 'Signal',
        mode: 'Ordinary',
        units: 'Accel',
        upperFreq: 16000,
        filterFreq: 2,
        size: 65536,
        avgCount: 0,
        input: 'PlugAndPlay',
        signalValueType: 'Rms',
        synchronization: 'Free',
        ...std3300DefaultLimits('Accel'),
        frequencyComment: '',
        customRouteName: null,
        legacySynchField: null,
    }
}

/** Вычисляет настройки, которые Legacy меняет при выборе скалярного режима. */
export function selectStd3300ScalarMode(
    fields: Std3300FormFields,
    mode: Std3300ScalarMode,
): Std3300FormFields {
    return {
        ...fields,
        inputKind: 'Scalar',
        customRouteName: fields.inputKind === 'Scalar' ? fields.customRouteName : null,
        mode,
        units: isStd3300Amplitude(mode) ? 'Speed' : 'Unknown',
        ...(hidesStd3300Frequencies(mode) ? {} : {upperFreq: 1000, filterFreq: 2}),
        avgCount: 0,
        input: null,
        signalValueType: null,
        synchronization: null,
        ...std3300DefaultLimits('Speed'),
    }
}

/** Извлекает пояснение выбора частоты из метаданных или протокольного комментария. */
export function std3300FrequencyComment(body: Record<string, unknown>): string {
    if (typeof body.frequencyComment === 'string') return body.frequencyComment
    const comment = typeof body.legacyComment === 'string' ? body.legacyComment : ''
    const commentStart = comment.indexOf(';')
    if (commentStart < 0) return ''
    const commentEnd = comment.indexOf('|', commentStart + 1)
    return comment.slice(commentStart + 1, commentEnd < 0 ? undefined : commentEnd)
}

/** Определяет функции с унаследованными кодами CAcsMode до их первой ручной правки. */
export function isConvertedStd3300Function(body: Record<string, unknown> | undefined) {
    return (
        body?.deviceType === 'STD3300' &&
        body.legacyDeviceTypeField === 18 &&
        body.legacyInputField === 8 &&
        body.legacyScaleField === 39 &&
        ((body.inputKind === 'Spectrum' && body.legacyTypeField === 1) ||
            (body.inputKind === 'Signal' && body.legacyTypeField === 2 && body.filterFreq === 5) ||
            (body.inputKind === 'Scalar' &&
                body.legacyTypeField === 3 &&
                (body.size === 1 || [20, 21, 22].includes(Number(body.legacyModeField)))))
    )
}

// UnitRouteDlg::setPoint выбирает первый элемент списка для отсутствующего кода.
// Эти значения нужны только форме до явного изменения и сохранения точки.
function convertedFields(body: Record<string, unknown>): Record<string, unknown> {
    const scalar = body.inputKind === 'Scalar'
    const options = scalar ? std3300ScalarUnits : std3300SignalUnits
    const mode = scalar
        ? (std3300ScalarModes.find((value) => value === body.mode) ?? 'WaveRms')
        : body.legacyModeField === 2
          ? 'Rounded'
          : 'Ordinary'
    const fixed = scalar && !isStd3300Amplitude(mode)
    const hidden = hidesStd3300Frequencies(mode)
    const units = fixed ? 'Unknown' : (options.find((unit) => unit === body.units) ?? options[0])
    const comment = typeof body.legacyComment === 'string' ? body.legacyComment : ''
    const limits = /\[(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\]/u.exec(comment)
    const defaults = std3300DefaultLimits(body.units === 'Accel' ? 'Accel' : 'Unknown')
    return {
        ...body,
        inputKind: scalar ? 'Scalar' : 'Signal',
        mode,
        units,
        input: scalar ? null : 'PlugAndPlay',
        signalValueType: scalar ? null : 'Rms',
        synchronization: scalar ? null : 'Free',
        size: scalar ? null : (std3300Sizes.find((size) => size === body.size) ?? std3300Sizes[0]),
        // HideAndShowControls сбрасывает для скаляра усреднение и ставит частоту 1 кГц.
        upperFreq: scalar && !hidden ? 1000 : body.upperFreq,
        avgCount: scalar ? 0 : body.avgCount,
        warnLimit: limits ? Number(limits[1]) : (body.warnLimit ?? defaults.warnLimit),
        alarmLimit: limits ? Number(limits[2]) : (body.alarmLimit ?? defaults.alarmLimit),
    }
}

function readBody(source: Record<string, unknown>): Std3300FormFields | null {
    const body = isConvertedStd3300Function(source) ? convertedFields(source) : source
    if (body.deviceType !== 'STD3300') return null
    const unit = z.enum(units).safeParse(body.units)
    if (!unit.success) return null
    const defaults = std3300DefaultLimits(unit.data)
    const parsed = formSchema.safeParse({
        ...body,
        upperFreq: body.upperFreq ?? null,
        filterFreq: body.filterFreq ?? null,
        size: body.size ?? null,
        avgCount: body.avgCount ?? 0,
        input: body.input ?? null,
        signalValueType: body.signalValueType ?? null,
        synchronization: body.synchronization ?? null,
        warnLimit: body.warnLimit === undefined ? defaults.warnLimit : body.warnLimit,
        alarmLimit: body.alarmLimit === undefined ? defaults.alarmLimit : body.alarmLimit,
        frequencyComment: std3300FrequencyComment(body),
        customRouteName: normalizeRouteFunctionDisplayName(body.displayName),
        legacySynchField: typeof body.legacySynchField === 'number' ? body.legacySynchField : null,
    })
    if (!parsed.success) return null
    const {inputKind, mode} = parsed.data
    return inputKind === 'Signal'
        ? std3300SignalModes.some((value) => value === mode)
            ? parsed.data
            : null
        : std3300ScalarModes.some((value) => value === mode)
          ? parsed.data
          : null
}

/** Читает параметры функции без перезаписи скрытых значений. */
export function readStd3300FormFields(item: RouteItem): Std3300FormFields | null {
    return readBody(unwrap(item.measurementConfig)?.body ?? item.measurementConfig)
}

/** Собирает каноническую конфигурацию новой функции для сервера. */
export function newStd3300MeasurementConfig(
    fields: Std3300FormFields,
    kind: ConfigKind = 'standard',
): JsonObject {
    const signal = fields.inputKind === 'Signal'
    const displayName = normalizeRouteFunctionDisplayName(fields.customRouteName)
    return {
        [kind]: {
            deviceType: 'STD3300',
            fulcrumNo: fields.fulcrumNo,
            direction: fields.direction,
            unitChannelNo: null,
            inputKind: fields.inputKind,
            mode: fields.mode,
            units: fields.units,
            avgCount: fields.avgCount,
            warnLimit: fields.warnLimit,
            alarmLimit: fields.alarmLimit,
            ...(displayName ? {displayName} : {}),
            ...(hidesStd3300Frequencies(fields.mode)
                ? {}
                : {upperFreq: fields.upperFreq, filterFreq: fields.filterFreq}),
            ...(signal
                ? {
                      size: fields.size,
                      scale: 'Linear',
                      input: fields.input,
                      signalValueType: fields.signalValueType,
                      synchronization: fields.synchronization,
                  }
                : {}),
        },
    }
}

const mutableFields = [
    'units',
    'upperFreq',
    'filterFreq',
    'size',
    'avgCount',
    'input',
    'signalValueType',
    'synchronization',
    'warnLimit',
    'alarmLimit',
] as const

/** Меняет только разрешённые поля без смены режима или измерительной точки. */
export function updateStd3300MeasurementConfig(
    config: JsonObject,
    fields: Std3300FormFields,
): JsonObject {
    const kind = wrappers.find((key) => key in config)
    const body = kind && config[kind]
    if (!kind || !body || typeof body !== 'object' || Array.isArray(body))
        throw new Error('Для функции не получены настройки СТД-3300.')
    const before = readBody(body)
    if (!before) throw new Error('Параметры функции не поддерживаются редактором СТД-3300.')
    if (isConvertedStd3300Function(body)) {
        const next = newStd3300MeasurementConfig(fields, kind)
        const inner = next[kind]
        if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
            if (fields.frequencyComment) inner.frequencyComment = fields.frequencyComment
            // getPoint не перезаписывает частоты, если оба поля скрыты и нет выбора.
            if (hidesStd3300Frequencies(fields.mode) && fields.mode === before.mode) {
                inner.upperFreq = before.upperFreq
                inner.filterFreq = before.filterFreq
            }
        }
        return next
    }
    if (before.mode !== fields.mode || before.inputKind !== fields.inputKind)
        throw new Error('Смена режима требует отдельного сохранения.')
    const next = {...body}
    for (const key of mutableFields) if (before[key] !== fields[key]) next[key] = fields[key]
    const displayName = normalizeRouteFunctionDisplayName(fields.customRouteName)
    if (before.customRouteName !== displayName) next.displayName = displayName
    return {...config, [kind]: next}
}
