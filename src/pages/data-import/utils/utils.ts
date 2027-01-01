import {positiveIdSchema, parseSchema} from '@/shared/lib/validation'

import type {DeviceInventoryRoute, RouteInventoryResult} from '../model/route-exchange'
import type {
    ImportMode,
    ImportRoute,
    ImportRouteType,
    ImportSource,
    ReceptionReport,
    ReceptionState,
    SupportedFamily,
} from '../model/types'

const std3300SpecialRouteNames: Partial<Record<number, string>> = {
    [-1]: '[ВНЕ МАРШРУТА]',
    [-2]: '[ДЛИННАЯ ВОЛНА]',
    [-4]: '[РАЗГОН/ВЫБЕГ]',
}

/** Возвращает название записи памяти СТД-3300 для таблицы. */
export function getStd3300InventoryRouteName(route: DeviceInventoryRoute): string {
    return std3300SpecialRouteNames[route.number] ?? route.name
}

/** Проверяет, что запись занимает обычный маршрутный слот СТД-3300. */
export function isStd3300NormalSlot({kind, number}: DeviceInventoryRoute): boolean {
    return kind === 'NormalRoute' && Number.isInteger(number) && number >= 0 && number <= 99
}

/** Разрешает выбор задания для удаления при наличии данных для сверки с прибором. */
export function canDeleteStd3300Route(route: DeviceInventoryRoute): boolean {
    return (
        isStd3300NormalSlot(route) &&
        !!route.routeInfoSemanticSha256 &&
        route.measuredPointCount !== null
    )
}

/** Возвращает подтверждённые слоты в порядке каталога, если доступны все выбранные задания. */
export function getStd3300DeletionRoutes(
    inventory: RouteInventoryResult,
    numbers: ReadonlySet<number>,
) {
    if (inventory.state !== 'ready' || !inventory.routes || !numbers.size) return []
    const selected = inventory.routes.filter((route) => numbers.has(route.number))
    if (selected.length !== numbers.size || !selected.every(canDeleteStd3300Route)) return []
    return new Set(selected.map((route) => route.number)).size === selected.length ? selected : []
}

/** Передаёт только ссылки на маршруты в порядке строк задания. */
export function getStdRouteSelections(entries: readonly {uid: number; measureRouteId: number}[]) {
    return entries.map(({uid, measureRouteId}) => ({uid, measureRouteId}))
}

/** Находит название типа маршрута в каталоге. */
export function getTaskRouteTypeName(
    route: Pick<ImportRoute, 'routeTypeId'>,
    types: ImportRouteType[],
): string {
    return (
        types.find((type) => type.id === route.routeTypeId)?.name ??
        (route.routeTypeId ? 'Тип недоступен' : 'Тип не указан')
    )
}

/** Показывает тип маршрута, число функций и прибор из сохранённых настроек. */
export function getTaskRouteLabel(
    route: Pick<ImportRoute, 'functionCount' | 'deviceLabels'>,
    typeName: string,
): string {
    const devices = route.deviceLabels?.join(', ') || 'Прибор не указан'
    return `${typeName} · ${route.functionCount} функц. · ${devices}`
}

/** Проверяет наличие узкого серверного контракта приёма для семейства. */
export function isSupportedFamily(value: string | null | undefined): value is SupportedFamily {
    return value === 'STD500' || value === 'STD3300'
}

/** Читает последнюю вкладку раздела из локальных настроек пользователя. */
export function readImportMode(userId: number | undefined): ImportMode {
    try {
        if (
            userId !== undefined &&
            localStorage.getItem(`diez.data-import.mode.${userId}`) === 'receive'
        )
            return 'receive'
    } catch {
        // Хранилище может быть недоступно в текущем профиле браузера.
    }
    return 'routes'
}

/** Запоминает выбранную вкладку отдельно от последнего открытого раздела. */
export function saveImportMode(userId: number | undefined, mode: ImportMode): void {
    if (userId === undefined) return
    try {
        localStorage.setItem(`diez.data-import.mode.${userId}`, mode)
    } catch {
        // Вкладки остаются доступными при отключённом хранилище.
    }
}

/** Восстанавливает параметры страницы из URL с учётом настроек пользователя. */
export function getImportContext(params: URLSearchParams, defaultMode: ImportMode = 'routes') {
    const rawRoute = params.get('route') ?? ''
    const routeId = /^[1-9]\d*$/.test(rawRoute) ? Number(rawRoute) : null
    const mode = params.get('mode')
    return {
        source: (params.get('source') === 'files' ? 'files' : 'device') as ImportSource,
        mode: mode === 'receive' || mode === 'routes' ? mode : defaultMode,
        deviceId: params.get('device') ?? '',
        routeId: routeId !== null && Number.isSafeInteger(routeId) ? routeId : null,
    }
}

/** Отличает полный, пустой, частичный и неуспешный предметный ответ. */
export function getReceptionState(report: ReceptionReport): ReceptionState {
    if (!report.success) return (report.measuredPointCount ?? 0) > 0 ? 'partial' : 'error'
    if (report.blockReasons.length || report.measuredPointCount === null) return 'partial'
    if (report.noMeasuredData || report.measuredPointCount === 0) return 'empty'
    return 'ready'
}

/** Проверяет положительный целочисленный идентификатор перед обращением к API. */
export function requirePositiveId(value: number): number {
    return parseSchema(positiveIdSchema, value)
}

/** Описывает неполное чтение, включая сбой без отброшенных кадров. */
export function describeStd510PartialRead(report: {
    sourceReadStatus: string
    unassignedFrameCount: number
    excludedFrames: readonly unknown[]
}) {
    const excluded = Math.max(report.unassignedFrameCount, report.excludedFrames.length)
    if (excluded > 0) return `Прочитано с ошибкой: ${excluded}`
    return report.sourceReadStatus === 'CAPTURE_PARTIAL' ? 'Часть данных не считана' : null
}
