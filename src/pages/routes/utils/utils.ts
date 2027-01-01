import {falconStandardName} from '../devices/falcon/model/falcon-names'
import {std510StandardName} from '../devices/std510/model/std510-names'
import type {EditorConfig, EditorConfigFields} from '../model/editor-config'
import {normalizeRouteFunctionDisplayName} from '../model/route-function-display-name'
import type {ConfigKind, FunctionFields, MeasureRoute, RouteItem} from '../model/types'

export const directions: Record<string, string> = {
    Vert: 'Вертикальное',
    Horz: 'Горизонтальное',
    Axial: 'Осевое',
    Bend: 'Изгиб',
    Tacho: 'Тахометр',
    Value: 'Без направления',
}

/** Отображает только скалярное значение, не преобразуя неизвестный объект в текст. */
export function display(value: unknown, fallback = '—'): string {
    return ['string', 'number', 'boolean'].includes(typeof value) ? String(value) : fallback
}

/** Переводит известные режимы СТД-500, сохраняя неизвестное значение API. */
export function std500ModeLabel(value: unknown): string {
    if (value === 'Ordinary') return 'Прямой'
    if (value === 'Rounded') return 'Огибающая'
    return display(value)
}

/** Переводит обозначение величины СТД-500 без предположений о масштабе единиц. */
export function std500UnitsLabel(value: unknown): string {
    return value === 'Speed' ? 'Скорость (мм/с)' : display(value)
}

/** Отображает частоту из API в килогерцах, сохраняя отсутствие значения. */
export function frequencyKhz(value: unknown): string {
    return typeof value === 'number' && Number.isFinite(value)
        ? display(value / 1000)
        : display(value)
}

/** Читает название направления без обращения к унаследованным свойствам объекта. */
export function directionLabel(value: unknown): string {
    const key = display(value)
    return Object.hasOwn(directions, key) ? directions[key]! : key
}

/** Показывает название вида измеряемых данных, сохраняя неизвестные значения API. */
export function inputKindLabel(value: unknown): string {
    const labels: Record<string, string> = {
        Signal: 'Сигнал',
        Spectrum: 'Спектр',
        Scalar: 'Параметр',
        Manual: 'Ручной ввод',
    }
    const key = display(value, 'Функция')
    return Object.hasOwn(labels, key) ? labels[key]! : key
}

/** Формирует имя функции СТД-500 по правилу Legacy из параметров измерения. */
export function std500Identifier(mode: unknown, upperFreq: unknown, filterFreq: unknown): string {
    if (typeof upperFreq !== 'number' || !Number.isFinite(upperFreq)) return '—'
    if (mode === 'Ordinary') return `Си${upperFreq}п`
    if (mode === 'Rounded' && typeof filterFreq === 'number' && Number.isFinite(filterFreq))
        return `Си${upperFreq}о${filterFreq.toFixed(1)}`
    return '—'
}

/** Формирует имя функции СТД-3300 по правилам CAcsMode::routeName в Legacy. */
export function std3300RouteName(data: object): string | null {
    const fields = data as Record<string, unknown>
    const {inputKind, mode, upperFreq, filterFreq} = fields
    if (inputKind === 'Signal') {
        if (typeof upperFreq !== 'number' || !Number.isFinite(upperFreq)) return null
        if (mode === 'Ordinary') return `Си${upperFreq}п`
        if (mode === 'Rounded' && typeof filterFreq === 'number' && Number.isFinite(filterFreq))
            return `Си${upperFreq}о${filterFreq.toFixed(1)}`
        return null
    }
    if (inputKind !== 'Scalar') return null
    const units: Record<string, string> = {
        Accel: 'м/с2',
        Speed: 'мм/с',
        Shift: 'мкм',
        Mv: 'мV',
        G: 'g',
        Unknown: 'Нет',
    }
    const unit = units[String(fields.units)]
    const names: Record<string, string> = {
        PeakFactor: 'СкPeakFct',
        Excess: 'СкEx',
        Asymmetry: 'СкAsymmetry',
        Frequency: 'СкFreq',
        Phase: 'СкPhase',
    }
    if (typeof mode !== 'string') return null
    if (names[mode]) return names[mode]
    if (!unit) return null
    const unitNames: Record<string, string> = {
        WaveRms: 'СкRMS_Си_',
        WavePeak: 'СкPeak_Си_',
        WavePeakToPeak: 'СкRange_Си_',
        AbsolutePeak: 'СкPeak_',
        AbsolutePeakToPeak: 'СкRange_',
    }
    if (unitNames[mode]) return unitNames[mode] + unit
    if (mode === 'AbsoluteRms' && typeof upperFreq === 'number') {
        // В Legacy новая скалярная функция без выбора синхронизации получает код 15.
        const duration = typeof fields.legacySynchField === 'number' ? fields.legacySynchField : 15
        return `СкRMS_${unit} (${duration}-${upperFreq}Гц)`
    }
    return null
}

/** Строит краткое название функции из её вида данных и сохранённой верхней частоты. */
export function functionLabel(item: Pick<RouteItem, 'measurementConfig'>): string {
    const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
    const mode =
        body.deviceType === 'STD500'
            ? body.mode === 'Ordinary'
                ? ' НЧ'
                : body.mode === 'Rounded'
                  ? ' огибающей'
                  : ''
            : ''
    return (
        inputKindLabel(body.inputKind) +
        mode +
        (typeof body.upperFreq === 'number' ? ' ' + body.upperFreq + ' Гц' : '')
    )
}

/** Показывает в дереве имя функции с учётом прибора. */
export function functionTreeLabel(
    item: Pick<RouteItem, 'measurementConfig'>,
    diagnostic = false,
): string {
    const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
    if (
        !diagnostic &&
        typeof body.deviceType === 'string' &&
        body.deviceType.toUpperCase() === 'FALCON'
    )
        return (
            normalizeRouteFunctionDisplayName(body.displayName) ??
            falconStandardName(body) ??
            functionLabel(item)
        )
    if (
        !diagnostic &&
        (body.deviceType === 'STD500' ||
            body.deviceType === 'STD510' ||
            body.deviceType === 'STD3300')
    ) {
        const displayName = normalizeRouteFunctionDisplayName(body.displayName)
        if (displayName) return displayName
        if (body.deviceType === 'STD510') return std510StandardName(body) ?? functionLabel(item)
    }
    if (body.deviceType === 'STD3300') return std3300RouteName(body) ?? functionLabel(item)
    return body.deviceType === 'STD500' && body.inputKind === 'Signal'
        ? std500Identifier(body.mode, body.upperFreq, body.filterFreq)
        : functionLabel(item)
}

/** Читает ровно одну каноническую обёртку конфигурации v5. */
export function unwrap(config: EditorConfig): {kind: ConfigKind; body: EditorConfigFields} | null {
    const keys = Object.keys(config)
    if (keys.length !== 1 || !['standard', 'special', 'rms'].includes(keys[0]!)) return null
    const kind = keys[0] as ConfigKind
    const body = config[kind]
    return body && typeof body === 'object' && !Array.isArray(body) ? {kind, body} : null
}

/** Возвращает безопасный ID из URL, включая временные ID новых функций. */
export function urlId(value: string | null): number | null {
    if (!value || !/^-?[1-9]\d*$/.test(value)) return null
    const id = Number(value)
    return Number.isSafeInteger(id) ? id : null
}

/** Сравнивает JSON независимо от порядка ключей объекта. */
export function fingerprint(value: unknown): string {
    if (Array.isArray(value)) return '[' + value.map(fingerprint).join(',') + ']'
    if (value && typeof value === 'object')
        return (
            '{' +
            Object.entries(value)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, child]) => JSON.stringify(key) + ':' + fingerprint(child))
                .join(',') +
            '}'
        )
    return JSON.stringify(value) ?? 'null'
}

/** Строит дерево по опорам и направлениям, сохраняя все функции и их порядок. */
export function groupItems(items: RouteItem[]) {
    const groups = new Map<string, {point: string; direction: string; items: RouteItem[]}>()
    for (const item of [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)) {
        const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
        const point = display(body.fulcrumNo)
        const direction = display(body.direction, 'Не определено')
        const key = point + ':' + direction
        if (!groups.has(key)) groups.set(key, {point, direction, items: []})
        groups.get(key)!.items.push(item)
    }
    return [...groups.values()]
}

/** Собирает направления в том порядке, в котором они видны в дереве маршрута. */
export function routeTreePoints(groups: ReturnType<typeof groupItems>, orderFulcrums = false) {
    const points = new Map<string, typeof groups>()
    for (const group of groups) {
        const directions = points.get(group.point)
        if (directions) directions.push(group)
        else points.set(group.point, [group])
    }
    const rows = [...points].map(([point, directions]) => ({point, directions}))
    return orderFulcrums
        ? rows.sort((a, b) => a.point.localeCompare(b.point, 'ru', {numeric: true}))
        : rows
}

/** После удаления выбирает следующую строку в порядке дерева, в конце — предыдущую. */
export function selectionAfterDelete(
    items: RouteItem[],
    deletedId: number,
    savedCalculation?: RouteItem[],
) {
    const remaining = savedCalculation && new Set(savedCalculation.map((row) => row.id))
    const before = remaining
        ? items.filter((row) => row.id === deletedId || remaining.has(row.id))
        : items
    const rows = routeTreePoints(groupItems(before), !!savedCalculation).flatMap(({directions}) =>
        directions.flatMap((group) => group.items),
    )
    const index = rows.findIndex((row) => row.id === deletedId)
    return index < 0 ? null : (rows[index + 1]?.id ?? rows[index - 1]?.id ?? null)
}

/** Объясняет, почему маршрут нельзя безопасно сохранить подключённым адаптером. */
export function readOnlyReason(route: MeasureRoute): string {
    if (route.raw.deviceSnapshot || route.raw.deviceExtension || route.raw.std3300Editor)
        return 'Маршрут содержит приборный снимок или расширение. Для его записи нужен отдельный адаптер без потери данных.'
    const known = new Set([
        'id',
        'uid',
        'name',
        'routeTypeId',
        'items',
        'routeContractVersion',
        'targetDeviceTypeCode',
        'deviceSnapshot',
    ])
    if (Object.keys(route.raw).some((key) => !known.has(key)))
        return 'Маршрут содержит дополнительные поля неизвестной версии. Доступен просмотр.'
    for (const item of route.items) {
        const parsed = unwrap(item.measurementConfig)
        if (!parsed || item.raw.requiresConfigKindSelection)
            return 'У функции не определён однозначный вариант конфигурации. Автоматическое преобразование отключено.'
        if (
            ['std3300Scalar', 'std3300Parameters'].some((key) => key in parsed.body) ||
            ['signalValueType', 'synchronization'].some(
                (key) =>
                    key in parsed.body &&
                    (parsed.body.deviceType !== 'STD500' || parsed.body[key] !== null),
            )
        )
            return 'У функции есть приборные расширения, требующие специального контракта записи.'
        const itemKeys = new Set(['id', 'tagAddr', 'enabled', 'sortOrder', 'measurementConfig'])
        if (Object.keys(item.raw).some((key) => !itemKeys.has(key)))
            return 'У функции есть дополнительные поля неизвестной версии. Доступен просмотр.'
        if (!['Signal', 'Spectrum', 'Scalar', 'Manual'].includes(display(parsed.body.inputKind)))
            return 'Вид данных функции не поддерживается редактором.'
        if (
            parsed.body.deviceType !== 'STD500' &&
            parsed.body.inputKind !== 'Manual' &&
            (!Number.isSafeInteger(parsed.body.unitChannelNo) ||
                Number(parsed.body.unitChannelNo) <= 0)
        )
            return 'Для записи этой функции без канала агрегата нужен отдельный приборный адаптер. Доступен просмотр.'
        if (parsed.body.inputKind === 'Manual' && !parsed.body.unitChannelNo && !item.tagAddr)
            return 'У ручной функции нет адреса. Автоматическое назначение адреса не подтверждено; доступен просмотр.'
    }
    return ''
}

/** Определяет приборный контекст без догадок по номеру канала. */
export function deviceTypes(route: MeasureRoute): string[] {
    return [
        ...new Set(
            route.items.map((item) =>
                display(unwrap(item.measurementConfig)?.body.deviceType, 'Не указан'),
            ),
        ),
    ]
}

/** Создаёт значения формы из сохранённой функции. */
export function functionFields(item: RouteItem): FunctionFields {
    const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
    const number = (
        key: 'upperFreq' | 'size' | 'avgCount' | 'filterFreq' | 'warnLimit' | 'alarmLimit',
    ) => {
        const value = body[key]
        return typeof value === 'number' ? value : null
    }
    return {
        fulcrumNo: Number(body.fulcrumNo),
        direction: display(body.direction, ''),
        mode: display(body.mode, ''),
        upperFreq: number('upperFreq') ?? '',
        size: number('size') ?? '',
        avgCount: number('avgCount') ?? '',
        filterFreq: number('filterFreq') ?? '',
        warnLimit: number('warnLimit'),
        alarmLimit: number('alarmLimit'),
        comment: display(body.comment, ''),
    }
}

/** Меняет только поля формы, оставляя неизвестную часть конфигурации нетронутой. */
export function applyFields(item: RouteItem, fields: Partial<FunctionFields>): RouteItem {
    const parsed = unwrap(item.measurementConfig)
    if (!parsed) throw new Error('Неоднозначная конфигурация функции')
    const body = {...parsed.body}
    for (const [key, value] of Object.entries(fields)) {
        if (value === '' && !(key in body)) continue
        body[key] = value
    }
    return {
        ...item,
        measurementConfig: {[parsed.kind]: body},
    }
}
