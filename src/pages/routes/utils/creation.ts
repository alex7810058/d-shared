import {
    emptyRouteDevices,
    std3300RouteDeviceCode,
    type EmptyRouteCreation,
    type ManualRouteCreation,
    type Std3300Creation,
} from '../model/creation'
import type {ConfigKind, JsonObject, MeasureRoute} from '../model/types'
import {fingerprint, unwrap} from './utils'

export {creationTemplate} from './creation-template'

/** Проверяет постусловия серверного шаблона СТД-3300 по контракту synthesis v1. */
export function assertSynthesisReadback(route: MeasureRoute, input: Std3300Creation): void {
    const profiles: Record<ConfigKind, [number, number][]> = {
        standard: [
            [1000, 16384],
            [16000, 65536],
        ],
        special: [[2000, 32768]],
        rms: [[1000, 16384]],
    }
    const common: JsonObject = {
        inputKind: 'Signal',
        mode: 'Ordinary',
        units: 'Accel',
        scale: 'Linear',
        avgCount: 0,
        filterFreq: 5,
        input: 'PlugAndPlay',
        deviceType: 'STD3300',
        unitChannelNo: null,
        signalValueType: 'Rms',
        synchronization: 'Free',
        warnLimit: 20,
        alarmLimit: 40,
    }
    const groups = new Map<string, JsonObject[]>()
    for (const [index, item] of route.items.entries()) {
        const config = unwrap(item.measurementConfig)
        if (
            !config ||
            config.kind !== input.template ||
            !item.enabled ||
            item.sortOrder !== index ||
            Object.entries(common).some(([key, value]) => config.body[key] !== value)
        )
            throw new Error('Параметры функции отличаются от шаблона СТД-3300')
        const key = fingerprint({
            fulcrumNo: config.body.fulcrumNo,
            direction: config.body.direction,
        })
        groups.set(key, [...(groups.get(key) ?? []), config.body])
    }
    if (groups.size !== input.groups.length) throw new Error('Число групп не соответствует заданию')
    for (const group of input.groups) {
        const items = groups.get(fingerprint(group)) ?? []
        const profile = profiles[input.template]
        if (
            items.length !== profile.length ||
            profile.some(
                ([upper, size]) =>
                    items.filter((body) => body.upperFreq === upper && body.size === size)
                        .length !== 1,
            )
        )
            throw new Error('Состав функций не соответствует выбранному шаблону')
    }
}

/** Начальные настройки нового задания из CAnStd3300, общие для трёх видов маршрута. */
export function initialStd3300Config(): Std3300Creation['config'] {
    return {usedChannels: 1, channelSensitivity1: 100, channelSensitivity2: 100}
}

/** Сверяет ID и содержимое пустого заголовка с отправленным G1. */
export function matchesEmptyRouteHeader(route: MeasureRoute, input: EmptyRouteCreation): boolean {
    return (
        Number.isSafeInteger(route.id) &&
        route.id > 0 &&
        route.uid === input.uid &&
        route.routeTypeId === input.routeTypeId &&
        route.name === input.name.trim() &&
        route.raw.targetDeviceTypeCode === emptyRouteDevices[input.family].code &&
        route.raw.deviceSnapshot == null &&
        route.items.length === 0
    )
}

/** Ищет новый пустой маршрут по независимо прочитанному списку после неизвестного исхода G1. */
export function reconcileManualCreation(
    rows: MeasureRoute[],
    input: ManualRouteCreation,
    expectedId?: number,
): MeasureRoute {
    const matches = rows.filter(
        (row) =>
            row.uid === input.uid &&
            row.id > 0 &&
            row.routeTypeId === input.routeTypeId &&
            (expectedId === undefined || row.id === expectedId),
    )
    if (matches.length !== 1 || !matchesEmptyRouteHeader(matches[0]!, input))
        throw new Error(
            'Не удалось однозначно найти созданный пустой маршрут. Повторная запись заблокирована.',
        )
    return matches[0]!
}

/** Сверяет неопределённое создание с единственным новым маршрутом без повторной записи. */
export function reconcileStd3300Creation(
    rows: MeasureRoute[],
    input: Std3300Creation,
    existingIds: number[],
): MeasureRoute {
    const matches = rows.filter((route) => {
        if (
            route.uid !== input.uid ||
            route.id <= 0 ||
            existingIds.includes(route.id) ||
            route.name !== input.name ||
            route.routeTypeId !== input.routeTypeId ||
            route.raw.targetDeviceTypeCode !== std3300RouteDeviceCode ||
            route.raw.deviceSnapshot != null
        )
            return false
        const extension = route.raw.deviceExtension
        if (
            !extension ||
            typeof extension !== 'object' ||
            Array.isArray(extension) ||
            extension.kind !== 'STD3300' ||
            extension.contractVersion !== 1 ||
            fingerprint(extension.config) !== fingerprint(input.config)
        )
            return false
        try {
            assertSynthesisReadback(route, input)
            return true
        } catch {
            return false
        }
    })
    if (matches.length !== 1)
        throw new Error(
            'Не удалось однозначно найти созданный маршрут с подтверждённым составом. Повторная запись заблокирована.',
        )
    return matches[0]!
}
