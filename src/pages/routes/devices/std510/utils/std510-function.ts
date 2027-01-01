import {normalizeRouteFunctionDisplayName} from '../../../model/route-function-display-name'
import type {JsonObject} from '../../../model/types'
import type {Std510FormFields} from '../model/std510-form'
import {std510StandardName} from '../model/std510-names'

const directionCode = {Vert: 1, Horz: 2, Axial: 4}
const directionLetter = {Vert: 'в', Horz: 'г', Axial: 'о'}

function pointLabel(fulcrumNo: number) {
    return String(fulcrumNo).padStart(2, '0')
}

function std510Comment(fields: Std510FormFields, identity: string, original: unknown = ''): string {
    const raw = typeof original === 'string' ? original : ''
    const separator = raw.indexOf(';')
    if (raw && (separator < 0 || raw.slice(0, separator).includes('|'))) return raw
    const point = pointLabel(fields.fulcrumNo) + directionLetter[fields.direction] + identity
    const tail = separator < 0 ? ';|' : raw.slice(separator)
    return `${point.padEnd(8, '_')} ${std510StandardName({...fields})}${tail}`
}

function settings(fields: Std510FormFields, originalSynch: number) {
    return {
        mode: fields.mode,
        units: fields.units,
        upperFreq: fields.upperFreq,
        filterFreq: fields.filterFreq,
        size: fields.size,
        legacyModeField: fields.mode === 'Rounded' ? 2 : 1,
        legacyUnitsField: fields.units === 'Speed' ? 2 : 1,
        legacySynchField: (originalSynch & ~0x0f) | Number(fields.synchronized),
    }
}

/** Формирует новую функцию по getPoint в Legacy СТД-510 и контракту G3.C2. */
export function newStd510Item(fields: Std510FormFields, unitId: string) {
    const delimiter = unitId.indexOf('%%')
    const identity = delimiter < 0 ? unitId : unitId.slice(0, delimiter).trim()
    if (!identity.trim()) throw new Error('У агрегата отсутствует приборное обозначение.')
    const displayName = normalizeRouteFunctionDisplayName(fields.customRouteName)
    return {
        id: -1,
        tagAddr: `STD510 F${pointLabel(fields.fulcrumNo)} ${fields.direction} ${fields.mode}`,
        enabled: true,
        sortOrder: 0,
        deviceId: null,
        devicePath: null,
        measurementConfig: {
            standard: {
                ...settings(fields, 0),
                ...(displayName ? {displayName} : {}),
                fulcrumNo: fields.fulcrumNo,
                direction: fields.direction,
                inputKind: 'Signal',
                deviceType: 'STD510',
                input: 'PlugAndPlay',
                scale: null,
                unitChannelNo: null,
                avgCount: 1,
                warnLimit: fields.warnLimit,
                alarmLimit: fields.alarmLimit,
                legacyDirectionField: directionCode[fields.direction],
                legacyTypeField: 2,
                legacyDeviceTypeField: 22,
                legacyInputField: 8,
                legacyScaleField: 39,
                legacyGainField: 1,
                legacyAggregateIdentity: identity,
                legacyComment: std510Comment(fields, identity),
            },
        },
    }
}

/** Меняет параметры существующей функции с сохранением привязки и исходных полей. */
export function updateStd510Item(item: JsonObject, fields: Std510FormFields): JsonObject {
    const config = item.measurementConfig
    const standard =
        config && typeof config === 'object' && !Array.isArray(config) ? config.standard : null
    if (!standard || typeof standard !== 'object' || Array.isArray(standard))
        throw new Error('Для функции не получены настройки СТД-510.')
    // getPoint читает отключённый фильтр прямого сигнала виброускорения как 0.
    // Историческое значение сохраняется при правке одной синхронизации.
    const profileChanged = (['mode', 'units', 'upperFreq', 'size', 'filterFreq'] as const).some(
        (key) => standard[key] !== fields[key],
    )
    const edited =
        profileChanged && fields.mode === 'Ordinary' && fields.units === 'Accel'
            ? {...fields, filterFreq: 0}
            : fields
    const originalSynch = Number(standard.legacySynchField)
    const synchChanged = ((originalSynch & 15) === 1) !== fields.synchronized
    const nextSettings: JsonObject = profileChanged
        ? settings(edited, originalSynch)
        : synchChanged
          ? {legacySynchField: (originalSynch & ~0x0f) | Number(fields.synchronized)}
          : {}
    const identity = standard.legacyAggregateIdentity
    const displayName = normalizeRouteFunctionDisplayName(fields.customRouteName)
    const nameChanged =
        fields.customRouteName !== undefined &&
        displayName !== normalizeRouteFunctionDisplayName(standard.displayName)
    const changed = profileChanged || synchChanged
    return {
        ...item,
        measurementConfig: {
            standard: {
                ...standard,
                ...nextSettings,
                ...(nameChanged ? {displayName} : {}),
                ...(changed && typeof identity === 'string' && identity.trim()
                    ? {legacyComment: std510Comment(edited, identity, standard.legacyComment)}
                    : {}),
            },
        },
    }
}
