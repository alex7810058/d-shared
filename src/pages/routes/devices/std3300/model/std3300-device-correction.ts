import type {Json, JsonObject, MeasureRoute} from '../../../model/types'
import {serializeStd3300Json, std3300RevisionSha256} from '../utils/std3300-revision'
import {std3300WireItems} from './std3300-edit'

type WireItem = ReturnType<typeof std3300WireItems>[number]
type State = 'AlreadyStd3300' | 'ForeignDefined' | 'Undefined'
export interface Std3300CorrectionPlan {
    base: MeasureRoute
    items: WireItem[]
    removedItemIds: number[]
    contract: {
        contractVersion: 1
        expectedExistingSemanticSha256: string
        expectedExistingItemCount: number
        expectedPlannedSemanticSha256: string
        expectedPlannedItemCount: number
        routeState: State
        confirmationRequired: boolean
        deviceTypeConfirmed: boolean
    }
}

function digest(items: WireItem[]) {
    const text = items
        .toSorted((a, b) => a.id - b.id)
        .map(
            (item) =>
                `${item.id}|${item.enabled ? 1 : 0}|${item.sortOrder}|${serializeStd3300Json(item.measurementConfig)}`,
        )
        .join('\n')
    return std3300RevisionSha256(text)
}
function body(item: WireItem) {
    const kinds = ['standard', 'special', 'rms'].filter((key) => {
        const value = item.measurementConfig[key]
        return value && typeof value === 'object' && !Array.isArray(value)
    })
    if (kinds.length !== 1)
        throw new Error('Для коррекции нужны однозначно заданные настройки функции.')
    return item.measurementConfig[kinds[0]!] as JsonObject
}
function integer(value: Json | undefined, name: string, min = -2147483648, max = 2147483647) {
    const number = Number(value)
    if (!Number.isInteger(number) || number < min || number > max)
        throw new Error(`Для коррекции не хватает исходного значения ${name}.`)
    return number
}
function ordinal(value: Json | undefined, values: Record<string, number>) {
    const number = typeof value === 'string' ? values[value] : undefined
    if (number === undefined) throw new Error('С этими настройками коррекция функции недоступна.')
    return number
}
const directions = {Vert: 1, Horz: 2, Axial: 4}
const scalarModes = {
    Frequency: 23,
    Phase: 24,
    Excess: 25,
    PeakFactor: 26,
    AbsolutePeak: 28,
    AbsolutePeakToPeak: 29,
    AbsoluteRms: 36,
    Asymmetry: 38,
    WaveRms: 39,
    WavePeak: 40,
    WavePeakToPeak: 41,
}
const unitCodes = {Unknown: -1, Mv: 0, Accel: 1, Speed: 2, Shift: 4, G: 7}
function type(config: JsonObject) {
    return ordinal(config.inputKind, {Signal: 2, Scalar: 3})
}
function mode(config: JsonObject) {
    return type(config) === 2
        ? ordinal(config.mode, {Ordinary: 1, Rounded: 2})
        : ordinal(config.mode, scalarModes)
}
function compare(first: number[], second: number[]) {
    const index = first.findIndex((value, position) => value !== second[position])
    return index < 0 ? 0 : first[index]! - second[index]!
}
function order(config: JsonObject) {
    return [
        integer(config.fulcrumNo, 'fulcrumNo'),
        integer(config.legacyDirectionField, 'legacyDirectionField', 0, 255) & 31,
        type(config),
        mode(config),
        ordinal(config.units, unitCodes),
        integer(config.upperFreq, 'upperFreq'),
        Number(config.filterFreq),
        integer(config.size, 'size'),
        integer(config.legacyScaleField, 'legacyScaleField', 0, 255),
        integer(config.legacyInputField, 'legacyInputField', 0, 255),
        integer(config.avgCount, 'avgCount'),
        integer(config.legacySynchField, 'legacySynchField', -32768, 32767),
    ]
}
function equality(config: JsonObject) {
    return [
        ...order(config),
        integer(config.legacyDirectionField, 'legacyDirectionField', 0, 255),
        typeof config.deviceType === 'string' ? config.deviceType : '',
    ]
}
function normalize(value: number, choices: number[], fallback: number) {
    return choices.find((choice) => value <= choice) ?? fallback
}
function convert(item: WireItem) {
    const config = body(item)
    const direction = integer(config.legacyDirectionField, 'legacyDirectionField', 0, 255)
    if ((direction & 31) !== ordinal(config.direction, directions))
        throw new Error('Исходное направление функции не совпадает с приборным кодом.')
    integer(config.legacyScaleField, 'legacyScaleField', 0, 255)
    integer(config.legacyInputField, 'legacyInputField', 0, 255)
    const gain = integer(config.legacyGainField, 'legacyGainField', -32768, 32767)
    const sync = integer(config.legacySynchField, 'legacySynchField', -32768, 32767)
    const upper = integer(config.upperFreq, 'upperFreq')
    const size = integer(config.size, 'size')
    const averages = integer(config.avgCount, 'avgCount')
    type(config)
    const nextGain = ((gain & ~15) | 1) & 65535
    Object.assign(config, {
        legacyScaleField: 39,
        legacyInputField: 8,
        legacyGainField: nextGain >= 32768 ? nextGain - 65536 : nextGain,
        legacySynchField: sync & 240,
        filterFreq: 5,
        upperFreq: normalize(upper, [500, 1000, 2000, 4000, 8000, 16000, 32000], 16000),
        avgCount: normalize(averages, [0, 1, 4, 5, 10, 20, 40, 50, 100], 0),
        deviceType: 'STD3300',
        ...(config.inputKind === 'Signal'
            ? {
                  size: normalize(size, [8192, 16384, 32768, 65536], 32768),
                  scale: 'Linear',
                  input: 'PlugAndPlay',
                  signalValueType: 'Rms',
                  synchronization: 'Free',
              }
            : {size: 1, scale: null, input: null, signalValueType: null, synchronization: null}),
    })
}
function close(first: JsonObject, second: JsonObject) {
    const a = order(first),
        b = order(second)
    return (
        [0, 1, 2, 3, 4, 7].every((index) => a[index] === b[index]) &&
        (a[5] === b[5] || 3 * a[5]! > b[5]!)
    )
}

/** Рассчитывает коррекцию correctDevType и cleanByFreq по контракту v5 и Legacy. */
export function planStd3300Correction(base: MeasureRoute): Std3300CorrectionPlan {
    if (
        base.raw.deviceSnapshot ||
        base.raw.deviceExtension?.kind !== 'STD3300' ||
        base.raw.deviceExtension.contractVersion !== 1 ||
        !base.raw.deviceExtension.config
    )
        throw new Error('Не удалось подтвердить семантическую конфигурацию СТД-3300 для коррекции.')
    const source = std3300WireItems(base)
    const loaded = source.toSorted((a, b) => {
        const first = body(a),
            second = body(b)
        return compare(
            [
                integer(first.fulcrumNo, 'fulcrumNo', 1),
                integer(first.legacyDirectionField, 'legacyDirectionField', 0, 255),
                type(first),
                mode(first),
                integer(first.upperFreq, 'upperFreq'),
            ],
            [
                integer(second.fulcrumNo, 'fulcrumNo', 1),
                integer(second.legacyDirectionField, 'legacyDirectionField', 0, 255),
                type(second),
                mode(second),
                integer(second.upperFreq, 'upperFreq'),
            ],
        )
    })
    let state: State = 'AlreadyStd3300'
    for (const item of loaded) {
        const rawDevice = body(item).deviceType
        if (rawDevice != null && typeof rawDevice !== 'string')
            throw new Error('Для функции указан неподдерживаемый тип прибора.')
        const device = (rawDevice ?? '').trim()
        if (!device || device === 'Undefined') {
            state = 'Undefined'
            break
        }
        if (device !== 'STD3300') {
            state = 'ForeignDefined'
            break
        }
    }
    if (state === 'AlreadyStd3300')
        throw new Error('Функции уже соответствуют СТД-3300. Коррекция не требуется.')
    const converted = structuredClone(source)
    converted.forEach(convert)
    for (const [index, item] of converted.entries()) {
        for (const other of converted.slice(index + 1)) {
            if (
                compare(order(body(item)), order(body(other))) === 0 &&
                serializeStd3300Json({
                    enabled: item.enabled,
                    measurementConfig: item.measurementConfig,
                }) !==
                    serializeStd3300Json({
                        enabled: other.enabled,
                        measurementConfig: other.measurementConfig,
                    })
            )
                throw new Error('Не удалось определить порядок совпадающих функций для коррекции.')
        }
    }
    converted.sort((a, b) => compare(order(body(a)), order(body(b))))
    const removedItemIds: number[] = []
    const unique: WireItem[] = []
    for (const item of converted) {
        const previous = unique.at(-1)
        if (
            previous &&
            serializeStd3300Json(equality(body(previous))) ===
                serializeStd3300Json(equality(body(item)))
        )
            removedItemIds.push(item.id)
        else unique.push(item)
    }
    const items: WireItem[] = []
    for (const item of unique) {
        const previous = items.at(-1)
        if (previous && close(body(previous), body(item))) removedItemIds.push(item.id)
        else items.push(item)
    }
    items.forEach((item, index) => {
        item.sortOrder = index
    })
    return {
        base,
        items,
        removedItemIds,
        contract: {
            contractVersion: 1,
            expectedExistingSemanticSha256: digest(source),
            expectedExistingItemCount: source.length,
            expectedPlannedSemanticSha256: digest(items),
            expectedPlannedItemCount: items.length,
            routeState: state,
            confirmationRequired: state === 'ForeignDefined',
            deviceTypeConfirmed: false,
        },
    }
}
