import {normalizeRouteFunctionDisplayName} from '../../../model/route-function-display-name'
import type {JsonObject} from '../../../model/types'
import {
    falconDefaultHighPass,
    falconDefaultVibrationKind,
    type FalconFormFields,
    readFalconConfigFields,
} from '../model/falcon-form'
import {
    falconAggregateIdentity,
    falconAnalyzerName,
    falconStandardName,
    storedFalconAnalyzerName,
} from '../model/falcon-names'

const directionCode = {Vert: 1, Horz: 2, Axial: 4}
const kindCode = {Spectrum: 1, Signal: 2, Scalar: 3}
const modeCode = {Ordinary: 1, Rounded: 2, Bearing: 20, Rms: 21, Temp: 22}
const unitsCode = {Accel: 1, Speed: 2, Shift: 4, Celsius: 11, Defect: 13}
const profileKeys = [
    'inputKind',
    'mode',
    'units',
    'sensor',
    'upperFreq',
    'filterFreq',
    'size',
    'avgCount',
    'overlap',
] as const
const legacyLimits = /\[[^/\]]*\/[^\]]*\]/u

function pointLabel(fulcrumNo: number) {
    return String(fulcrumNo).padStart(2, '0')
}

function falconCommentLimits(warning: number | null, alarm: number | null) {
    return `[${(warning ?? 0).toFixed(6)}/${(alarm ?? 0).toFixed(6)}]`
}

function profile(fields: FalconFormFields) {
    return {
        inputKind: fields.inputKind,
        mode: fields.mode,
        units: fields.units,
        upperFreq: fields.upperFreq,
        filterFreq: fields.filterFreq,
        size: fields.size,
        avgCount: fields.avgCount,
        analysisOverlapPercent: fields.overlap,
        legacyInputField: fields.overlap,
        legacyTypeField: kindCode[fields.inputKind],
        legacyModeField: modeCode[fields.mode],
        legacyUnitsField: unitsCode[fields.units],
        legacyScaleField: fields.sensor,
    }
}

/** Формирует функцию Falcon по ручному добавлению в Legacy и контракту G3.C2. */
export function newFalconItem(fields: FalconFormFields, unitId: string) {
    const identity = falconAggregateIdentity(unitId)
    if (!identity.trim()) throw new Error('У агрегата отсутствует приборное обозначение.')
    const analyzerName = falconAnalyzerName(fields, identity)
    const standardName = falconStandardName(fields)
    const displayName = normalizeRouteFunctionDisplayName(fields.customRouteName)
    const vibration = fields.mode === 'Rms'
    const highPass =
        fields.inputKind !== 'Scalar' || vibration ? fields.highPass : falconDefaultHighPass
    const vibrationKind = vibration ? fields.vibrationKind : falconDefaultVibrationKind
    const extraSettings =
        highPass !== falconDefaultHighPass || vibrationKind !== falconDefaultVibrationKind
            ? `|${highPass}|${vibrationKind}`
            : ''
    const comment = `${analyzerName} ${standardName};|${falconCommentLimits(fields.warnLimit, fields.alarmLimit)}${extraSettings}`
    return {
        id: -1,
        tagAddr: `Falcon F${pointLabel(fields.fulcrumNo)} ${fields.direction} ${fields.inputKind} ${fields.mode}`,
        enabled: true,
        sortOrder: 0,
        deviceId: null,
        devicePath: null,
        measurementConfig: {
            standard: {
                ...profile(fields),
                ...(displayName ? {displayName} : {}),
                fulcrumNo: fields.fulcrumNo,
                direction: fields.direction,
                deviceType: 'Falcon',
                input: null,
                scale: null,
                unitChannelNo: null,
                warnLimit: fields.warnLimit ?? 0,
                alarmLimit: fields.alarmLimit ?? 0,
                legacyDirectionField: directionCode[fields.direction],
                legacyDeviceTypeField: 16,
                legacyGainField: 0x80,
                legacySynchField: Number(fields.synchronized),
                legacyAggregateIdentity: identity,
                legacyComment: comment,
            },
        },
    }
}

/** Меняет выбранные параметры, сохраняя исходные привязки и параметры исторических функций. */
export function updateFalconItem(item: JsonObject, fields: FalconFormFields): JsonObject {
    const config = item.measurementConfig
    const standard =
        config && typeof config === 'object' && !Array.isArray(config) ? config.standard : null
    if (!standard || typeof standard !== 'object' || Array.isArray(standard))
        throw new Error('Для функции не получены настройки Falcon.')
    const previous = readFalconConfigFields(standard)
    if (!previous) throw new Error('Настройки функции Falcon не поддерживаются.')

    const next = {...standard}
    const displayName = normalizeRouteFunctionDisplayName(fields.customRouteName)
    if (displayName !== previous.customRouteName) next.displayName = displayName
    const profileChanged = profileKeys.some((key) => previous[key] !== fields[key])
    if (profileChanged) {
        // Значения редактора применяются к новому профилю сигнала. Правки имени
        // и метаданных не нормализуют ранее сохранённые настройки.
        const nextProfile = fields.inputKind === 'Signal' ? {...fields, avgCount: 1} : fields
        Object.assign(next, profile(nextProfile))
    }
    if (previous.synchronized !== fields.synchronized)
        next.legacySynchField =
            (Number(standard.legacySynchField) & ~0x0f) | Number(fields.synchronized)

    const limitsChanged =
        previous.warnLimit !== fields.warnLimit || previous.alarmLimit !== fields.alarmLimit
    if (previous.warnLimit !== fields.warnLimit) next.warnLimit = fields.warnLimit ?? 0
    if (previous.alarmLimit !== fields.alarmLimit) next.alarmLimit = fields.alarmLimit ?? 0
    if (previous.highPass !== fields.highPass && 'lowerCutoffFrequencyHz' in standard)
        next.lowerCutoffFrequencyHz = fields.highPass

    const extendedSettingsChanged =
        previous.highPass !== fields.highPass || previous.vibrationKind !== fields.vibrationKind
    if (profileChanged || limitsChanged || extendedSettingsChanged) {
        const parts =
            typeof standard.legacyComment === 'string' ? standard.legacyComment.split('|') : ['']
        const analyzerName = storedFalconAnalyzerName(previous, standard)
        const standardName = falconStandardName(fields)
        if (profileChanged && analyzerName && standardName) {
            const title = parts[0] ?? ''
            const separator = title.indexOf(';')
            const explanation = separator < 0 ? '' : title.slice(separator + 1)
            parts[0] = `${analyzerName} ${standardName};${explanation}`
        }
        const limitsPart = parts[1] ?? ''
        if (legacyLimits.test(limitsPart)) {
            if (limitsChanged)
                parts[1] = limitsPart.replace(
                    legacyLimits,
                    falconCommentLimits(fields.warnLimit, fields.alarmLimit),
                )
        } else {
            parts[1] = limitsPart + falconCommentLimits(fields.warnLimit, fields.alarmLimit)
        }
        if (profileChanged || extendedSettingsChanged) {
            parts[2] = String(fields.highPass)
            parts[3] = String(fields.vibrationKind)
        }
        next.legacyComment = parts.join('|')
    }

    return {...item, measurementConfig: {standard: next}}
}
