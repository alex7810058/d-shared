import {emptyRouteDevices, manualRouteDevices, std3300RouteDeviceCode} from '../model/creation'
import type {MeasureRoute, RouteOption} from '../model/types'
import {creationTemplate} from './creation-template'
import {unwrap, urlId} from './utils'

function storedRouteKey(userId: number, uid: number) {
    return `diez:measure-route:${userId}:${uid}`
}

/** Возвращает последнее сохранённое определение, открытое пользователем для агрегата. */
export function readMeasureRouteSelection(userId: number, uid: number): number | null {
    try {
        const id = urlId(localStorage.getItem(storedRouteKey(userId, uid)))
        return id !== null && id > 0 ? id : null
    } catch {
        return null
    }
}

/** Возвращает выбранный вид маршрута, для которого ещё нет определения. */
export function readMeasureRouteTypeSelection(userId: number, uid: number): number | null {
    try {
        const value = localStorage.getItem(storedRouteKey(userId, uid))
        const id = value?.startsWith('type:') ? urlId(value.slice(5)) : null
        return id !== null && id > 0 ? id : null
    } catch {
        return null
    }
}

/** Запоминает выбранный вид без создания маршрута. */
export function saveMeasureRouteTypeSelection(userId: number, uid: number, typeId: number) {
    try {
        localStorage.setItem(storedRouteKey(userId, uid), `type:${typeId}`)
    } catch {
        // При недоступном хранилище выбор продолжает работать через URL.
    }
}

/** Запоминает открытое определение без изменения его состояния на сервере. */
export function saveMeasureRouteSelection(userId: number, uid: number, id: number) {
    try {
        localStorage.setItem(storedRouteKey(userId, uid), String(id))
    } catch {
        // При недоступном хранилище выбор продолжает работать через URL.
    }
}

function nonEmptyString(value: unknown) {
    return typeof value === 'string' ? value.trim() : ''
}

function analyzerKey(value: string) {
    const normalized = value.toUpperCase().replace(/[^A-ZА-ЯЁ0-9]/gu, '')
    return normalized.replace(/^СТД/u, 'STD').replace(/^ФАЛЬКОН$/u, 'FALCON')
}

function analyzerInfo(typeValue: unknown, nameValue?: unknown) {
    const type = nonEmptyString(typeValue)
    const name = nonEmptyString(nameValue)
    const key = analyzerKey(type || name)
    if (!key || ['НЕУКАЗАН', 'НЕОПРЕДЕЛЕН', 'UNDEFINED', 'UNKNOWN'].includes(key)) return []
    const label =
        name || (['STD500', 'STD510', 'STD3300'].includes(key) ? 'STD-' + key.slice(3) : type)
    return [{key, label}]
}

/** Читает прибор из функций, снимка или подтверждённого приборного расширения. */
export function savedRouteAnalyzers(route: MeasureRoute) {
    const devices = route.items.flatMap((item) => {
        const config = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
        const code = config.legacyDeviceTypeField
        const family =
            code === std3300RouteDeviceCode
                ? 'STD3300'
                : Object.entries(emptyRouteDevices).find(([, device]) => device.code === code)?.[0]
        if (family && analyzerKey(nonEmptyString(config.deviceType)) !== family)
            return analyzerInfo(family === 'FALCON' ? 'Falcon' : family)
        return analyzerInfo(config.deviceType, config.deviceTypeName)
    })
    if (devices.length) return devices
    const snapshot = analyzerInfo(
        route.raw.deviceSnapshot?.deviceType,
        route.raw.deviceSnapshot?.deviceTypeName,
    )
    if (snapshot.length) return snapshot
    if (route.raw.targetDeviceTypeCode === manualRouteDevices.STD510.code)
        return analyzerInfo(manualRouteDevices.STD510.label)
    if (route.raw.targetDeviceTypeCode === manualRouteDevices.FALCON.code)
        return analyzerInfo(manualRouteDevices.FALCON.label)
    if (route.raw.targetDeviceTypeCode === 21) return analyzerInfo('STD500')
    if (route.raw.targetDeviceTypeCode === 18) return analyzerInfo('STD3300')
    const kind = route.raw.deviceExtension?.kind
    return kind === 'STD3300' ? analyzerInfo(kind) : []
}

/** Определяет неопределённый исходный прибор функций независимо от выбранного заголовка. */
export function hasUndefinedRouteSource(route: MeasureRoute): boolean {
    if (!route.items.length) return savedRouteAnalyzers(route).length === 0
    return route.items.some((item) => {
        const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
        const legacyCode = body.legacyDeviceTypeField
        if (legacyCode !== undefined) {
            const code = Number(legacyCode)
            return legacyCode === null || !Number.isInteger(code) || code === -1
        }
        const key = analyzerKey(nonEmptyString(body.deviceType))
        return ['', 'UNDEFINED', 'UNKNOWN', 'НЕОПРЕДЕЛЕН', 'НЕУКАЗАН'].includes(key)
    })
}

/** Сравнивает выбранную модель с каждым известным типом прибора сохранённого маршрута. */
export function hasAnalyzerMismatch(
    saved: ReturnType<typeof savedRouteAnalyzers>,
    selectedModel: string,
) {
    const key = analyzerKey(selectedModel)
    return key !== '' && key !== 'МОДЕЛЬНЕУКАЗАНА' && saved.some((device) => device.key !== key)
}

/** Формирует подпись измерительного маршрута с количеством функций и прибором. */
export function measurementRouteLabel(route: MeasureRoute, types: RouteOption[]) {
    const type =
        types.find((type) => type.id === route.routeTypeId)?.name ?? `Тип №${route.routeTypeId}`
    const label = `${type} · ${route.items.length} функц.`
    const analyzer = route.id > 0 ? routeAnalyzerLabel(route) : ''
    return analyzer ? `${label} · ${analyzer}` : label
}

/** Формирует подписи определений и добавляет номер только при совпадении основных полей. */
export function measurementRouteOptions(routes: MeasureRoute[], types: RouteOption[]) {
    return distinguishRouteOptions(
        routes.map((route) => ({
            value: String(route.id),
            label: measurementRouteLabel(route, types),
        })),
    )
}

/** Добавляет номер определения к совпадающим подписям вариантов маршрута. */
export function distinguishRouteOptions(options: {value: string; label: string}[]) {
    const counts = new Map<string, number>()
    for (const {label} of options) counts.set(label, (counts.get(label) ?? 0) + 1)
    return options.map(({label, value}) => ({
        value,
        label: counts.get(label) === 1 ? label : `${label} · №${value}`,
    }))
}

function routeAnalyzerLabel(route: MeasureRoute) {
    return [...new Set(savedRouteAnalyzers(route).map(({label}) => label))].join(', ')
}

/** Упорядочивает известные виды маршрутов, сохраняя порядок остальных вариантов. */
export function sortMeasurementRouteOptions(options: {value: string; label: string}[]) {
    const order = {standard: 0, special: 1, rms: 2}
    const rank = (label: string) => {
        const kind = creationTemplate(label.split(' · ')[0] ?? '')
        return kind === null ? 3 : order[kind]
    }
    return [...options].sort((a, b) => rank(a.label) - rank(b.label))
}

/** Формирует временные варианты для видов, которых нет среди маршрутов агрегата. */
export function missingMeasurementRouteOptions(routes: MeasureRoute[], types: RouteOption[]) {
    const kinds = new Set(
        routes.map((row) =>
            creationTemplate(types.find((type) => type.id === row.routeTypeId)?.name ?? ''),
        ),
    )
    const variants = [
        {value: 'standard', name: 'Основной'},
        {value: 'special', name: 'Специальный'},
        {value: 'rms', name: 'СКЗ'},
    ] as const
    return variants
        .filter(({value}) => !kinds.has(value))
        .map(({value, name}) => ({value, label: `${name} · 0 функц.`}))
}
