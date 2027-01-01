import {z} from 'zod'

import {normalizeRouteFunctionDisplayName} from '../../../model/route-function-display-name'
import type {RouteItem} from '../../../model/types'
import {unwrap} from '../../../utils/utils'

export const falconDirections = ['Horz', 'Vert', 'Axial'] as const
export const falconKinds = ['Spectrum', 'Signal', 'Scalar'] as const
export const falconSync = [false, true] as const
export const falconHighPass = [0, 2, 10] as const
export const falconVibrationKinds = [0, 1, 2] as const
export const falconDefaultHighPass = 10
export const falconDefaultVibrationKind = 0
const modes = ['Ordinary', 'Rounded', 'Bearing', 'Rms', 'Temp'] as const
const units = ['Accel', 'Speed', 'Shift', 'Celsius', 'Defect'] as const
const sensors = [1, 2, 3, 5, 7] as const
const overlap = [0, 50, 75] as const

const falconFormSchema = z.object({
    fulcrumNo: z.int().positive(),
    direction: z.enum(falconDirections),
    inputKind: z.enum(falconKinds),
    mode: z.enum(modes),
    sensor: z.literal(sensors),
    units: z.enum(units),
    upperFreq: z.number().nonnegative(),
    filterFreq: z.number().nonnegative(),
    size: z.int().nonnegative(),
    avgCount: z.int().nonnegative(),
    overlap: z.literal(overlap),
    synchronized: z.boolean(),
    highPass: z.literal(falconHighPass),
    vibrationKind: z.literal(falconVibrationKinds),
    warnLimit: z.number().nullable(),
    alarmLimit: z.number().nullable(),
    customRouteName: z.string().nullable(),
    comment: z.string(),
})

export type FalconFormFields = z.infer<typeof falconFormSchema>

export const falconDirectUpperFreq = [
    50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 40000, 80000,
]
const vibrationUpper = [50, 100, 200, 300, 1000, 2000, 3000, 20000, 40000]
const envelopeUpper = [19, 39, 78, 156, 312, 625, 1250, 2500, 5000]
const averages = [1, 2, 4, 5, 10, 20, 40, 50, 100]
const spectrumSizes = Array.from({length: 11}, (_, index) => 100 * 2 ** index)
export const falconSignalSizes = Array.from({length: 11}, (_, index) => 256 * 2 ** index)

/** Возвращает уставки режима Falcon из исходного редактора. */
export function falconDefaultLimits(
    mode: FalconFormFields['mode'],
    selectedUnits: FalconFormFields['units'],
) {
    if (mode === 'Bearing') return {warnLimit: 6, alarmLimit: 9}
    if (mode === 'Temp') return {warnLimit: 60, alarmLimit: 80}
    if (mode === 'Rms')
        return selectedUnits === 'Accel'
            ? {warnLimit: 20, alarmLimit: 40}
            : {warnLimit: 3, alarmLimit: 5}
    return {warnLimit: 0, alarmLimit: 0}
}

/** Настройки первой функции из set1000 и выбора направления Falcon. */
export function newFalconFormFields(fulcrumNo: number): FalconFormFields {
    return {
        fulcrumNo,
        direction: 'Horz',
        inputKind: 'Spectrum',
        mode: 'Ordinary',
        sensor: 1,
        units: 'Accel',
        upperFreq: 1000,
        filterFreq: 0,
        size: 800,
        avgCount: 4,
        overlap: 50,
        synchronized: false,
        highPass: falconDefaultHighPass,
        vibrationKind: falconDefaultVibrationKind,
        ...falconDefaultLimits('Ordinary', 'Accel'),
        customRouteName: null,
        comment: '',
    }
}

/** Извлекает параметры сохранённой функции без замены её измерительных настроек. */
export function readFalconFormFields(item: RouteItem): FalconFormFields | null {
    return readFalconConfigFields(unwrap(item.measurementConfig)?.body ?? item.measurementConfig)
}

/** Извлекает поля формы из тела параметров Falcon. */
export function readFalconConfigFields(body: Record<string, unknown>): FalconFormFields | null {
    const rawComment = typeof body.legacyComment === 'string' ? body.legacyComment : ''
    const [title = '', limitsPart, highPassPart, vibrationPart] = rawComment.split('|')
    const commentStart = title.indexOf(';')
    const limits = /\[([^/\]]+)\/([^\]]+)\]/u.exec(limitsPart ?? rawComment)
    const limit = (value: unknown, fallback: string | undefined) =>
        typeof value === 'number'
            ? value
            : value === null
              ? null
              : fallback !== undefined && Number.isFinite(Number(fallback))
                ? Number(fallback)
                : null
    const highPass = Number(highPassPart || (body.lowerCutoffFrequencyHz ?? undefined))
    const vibrationKind = Number(vibrationPart)
    const parsed = falconFormSchema.safeParse({
        ...body,
        sensor: body.legacyScaleField,
        overlap: body.legacyInputField ?? body.analysisOverlapPercent,
        synchronized:
            typeof body.legacySynchField === 'number' && (body.legacySynchField & 15) === 1,
        highPass:
            highPass === 0 || highPass === 2 || highPass === 10 ? highPass : falconDefaultHighPass,
        vibrationKind:
            vibrationKind === 1 || vibrationKind === 2 ? vibrationKind : falconDefaultVibrationKind,
        warnLimit: limit(body.warnLimit, limits?.[1]),
        alarmLimit: limit(body.alarmLimit, limits?.[2]),
        customRouteName: normalizeRouteFunctionDisplayName(body.displayName),
        comment:
            typeof body.comment === 'string'
                ? body.comment
                : typeof body.frequencyComment === 'string'
                  ? body.frequencyComment
                  : commentStart < 0
                    ? ''
                    : title.slice(commentStart + 1),
    })
    return parsed.success ? parsed.data : null
}

/** Возвращает доступные значения для выбранного типа и режима измерения. */
export function falconChoices(fields: FalconFormFields) {
    const {inputKind, mode, upperFreq} = fields
    const scalar = inputKind === 'Scalar'
    const signal = inputKind === 'Signal'
    const envelope = inputKind === 'Spectrum' && mode === 'Rounded'
    const filterLimit = upperFreq < 39 ? 4 : upperFreq < 78 ? 9 : 20
    return {
        mode: scalar
            ? (['Bearing', 'Rms', 'Temp'] as const)
            : signal
              ? (['Ordinary'] as const)
              : (['Ordinary', 'Rounded'] as const),
        sensor: mode === 'Temp' ? ([7] as const) : ([1, 2, 3, 5] as const),
        units:
            mode === 'Temp'
                ? (['Celsius'] as const)
                : mode === 'Bearing'
                  ? (['Defect'] as const)
                  : (['Accel', 'Speed', 'Shift'] as const),
        upperFreq: scalar
            ? mode === 'Rms'
                ? vibrationUpper
                : []
            : envelope
              ? envelopeUpper
              : falconDirectUpperFreq,
        filterFreq: envelope ? Array.from({length: filterLimit}, (_, index) => index + 1) : [],
        size: scalar
            ? [1]
            : signal
              ? falconSignalSizes
              : envelope
                ? spectrumSizes.slice(0, 7)
                : spectrumSizes,
        avgCount: signal ? [1] : averages,
        overlap,
    }
}

/** Устанавливает зависимые значения при явном изменении вида или режима. */
export function changeFalconProfile(
    fields: FalconFormFields,
    inputKind: FalconFormFields['inputKind'],
    mode: FalconFormFields['mode'],
    adding: boolean,
): FalconFormFields {
    const scalar = inputKind === 'Scalar'
    const signal = inputKind === 'Signal'
    const envelope = inputKind === 'Spectrum' && mode === 'Rounded'
    const selectedUnits =
        mode === 'Temp'
            ? 'Celsius'
            : mode === 'Bearing'
              ? 'Defect'
              : mode === 'Rms'
                ? 'Speed'
                : 'Accel'
    return {
        ...fields,
        inputKind,
        customRouteName: fields.inputKind === inputKind ? fields.customRouteName : null,
        mode,
        units: selectedUnits,
        sensor: mode === 'Temp' ? 7 : 1,
        upperFreq: scalar
            ? mode === 'Rms'
                ? 100
                : adding
                  ? 0
                  : fields.upperFreq
            : signal
              ? 40000
              : envelope
                ? 39
                : 5000,
        filterFreq: envelope ? 8 : 0,
        size: scalar ? 1 : signal ? 4096 : 1600,
        avgCount: signal ? 1 : fields.inputKind === inputKind ? fields.avgCount : 4,
        overlap:
            signal && fields.inputKind === 'Scalar'
                ? 0
                : !signal && fields.inputKind === 'Signal'
                  ? 50
                  : fields.overlap,
        highPass: mode === 'Temp' ? fields.highPass : 0,
        ...(scalar ? falconDefaultLimits(mode, selectedUnits) : {}),
    }
}
