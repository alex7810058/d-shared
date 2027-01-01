import {measurementConfigSchema} from '@/entities/route'

import type {ConfigKind, Json, JsonObject, MeasureRoute, RouteItem} from '../../../model/types'
import {serializeStd3300Json, std3300RevisionSha256} from '../utils/std3300-revision'
import {
    isConvertedStd3300Function,
    newStd3300FormFields,
    newStd3300MeasurementConfig,
    std3300Directions,
} from './std3300-form'

type Direction = 'Vert' | 'Horz' | 'Axial'

type StandardGroupScope =
    | {kind: 'fulcrum'; fulcrumNo: number}
    | {
          kind: 'direction'
          fulcrumNo: number
          direction: Direction
      }

type StandardReplacementScope = {kind: 'route'; fulcrumNumbers: number[]} | StandardGroupScope

export type Std3300FunctionCommand =
    | {action: 'replace-standard'; kind: ConfigKind; scope: StandardReplacementScope}
    | {action: 'add-group'; kind: ConfigKind; fulcrumNo: number; direction?: Direction}
    | {
          action: 'add'
          measurementConfig: JsonObject
          collisionDecision?: 'replace' | 'allow-duplicate'
      }
    | {action: 'edit'; itemId: number; measurementConfig: JsonObject}
    | {action: 'change-scalar-mode'; itemId: number; mode: string}
    | {action: 'delete'; itemId: number}
    | {action: 'delete-direction'; fulcrumNo: number; direction: Direction}
    | {action: 'delete-fulcrum'; fulcrumNo: number}
    | {action: 'clear'}

interface FunctionItem {
    id: number
    enabled: boolean
    sortOrder: number
    measurementConfig: JsonObject
}

interface SemanticMutation {
    contractVersion: 1
    action: 'edit-item' | 'delete-item' | 'delete-direction' | 'delete-fulcrum' | 'clear'
    expectedExistingSemanticSha256: string
    targetItemId: number | null
    targetFulcrumNo: number | null
    targetDirection: Direction | null
}

type ServerOperation =
    | {std3300SemanticRouteMutation?: never}
    | {std3300SemanticRouteMutation: SemanticMutation}
    | {
          std3300SemanticRouteStandardReplace: {
              contractVersion: 1
              expectedExistingSemanticSha256: string
              template: ConfigKind
              scope: StandardReplacementScope
          }
      }
    | {
          std3300SemanticDuplicateResolution: {
              contractVersion: 1
              action: 'replace' | 'allow-duplicate'
              sourceEqualityKey: string
              expectedExistingSemanticSha256: string
              expectedDuplicateMatchCount: number
              expectedExistingItemCount: number
              replaceItemId: number | null
          }
      }
    | {
          std3300SemanticRouteScalarModeEdit: {
              contractVersion: 1
              expectedExistingSemanticSha256: string
              targetItemId: number
              fromMode: string
              toMode: string
          }
      }

export interface Std3300FunctionPlan {
    base: MeasureRoute
    command: Std3300FunctionCommand
    operation: ServerOperation
    items: FunctionItem[]
    removedItemIds: number[]
    routeRemovalOnEmpty: boolean
}

/** Для совпадающей функции требуется решение пользователя, как в Legacy. */
export class Std3300DuplicateError extends Error {}

function baseSha(items: FunctionItem[]) {
    return std3300RevisionSha256(
        items
            .toSorted((a, b) => a.id - b.id)
            .map(
                ({id, enabled, measurementConfig}) =>
                    `${id}|${enabled ? '1' : '0'}|${serializeStd3300Json(measurementConfig)}`,
            )
            .join('\n'),
    )
}

function isObject(value: Json | undefined): value is JsonObject {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function unwrapConfig(config: JsonObject) {
    const keys = Object.keys(config)
    const kind = keys[0] as ConfigKind
    const body = config[kind]
    if (keys.length !== 1 || !['standard', 'special', 'rms'].includes(kind) || !isObject(body))
        throw new Error('Редактор СТД-3300 не поддерживает формат этой функции.')
    return {kind, body}
}

/** Читает исходную конфигурацию и порядок из ответа, сохраняя все серверные поля функции. */
export function std3300WireItems(route: MeasureRoute): FunctionItem[] {
    return route.items
        .map(({id, enabled, sortOrder, raw}) => {
            if (!isObject(raw.measurementConfig))
                throw new Error('Не удалось получить все настройки функции СТД-3300.')
            return {id, enabled, sortOrder, measurementConfig: raw.measurementConfig}
        })
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
}

function scalarText(value: Json | undefined) {
    return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : ''
}

function equalityKey(body: JsonObject) {
    return [
        Number(body.fulcrumNo),
        scalarText(body.inputKind),
        scalarText(body.mode),
        scalarText(body.direction),
        scalarText(body.units),
        scalarText(body.signalValueType ?? body.scale),
        scalarText(body.input),
        scalarText(body.deviceType),
        Number(body.size ?? 0),
        Number(body.upperFreq ?? 0),
        Number(body.filterFreq ?? 0),
        Number(body.avgCount ?? 0),
        scalarText(body.synchronization),
    ].join('|')
}

const amplitudeModes = new Set([
    'WaveRms',
    'WavePeak',
    'WavePeakToPeak',
    'AbsoluteRms',
    'AbsolutePeak',
    'AbsolutePeakToPeak',
])
const momentModes = new Set(['PeakFactor', 'Excess', 'Asymmetry'])

function transitionScalar(body: JsonObject, toMode: string) {
    const fromMode = scalarText(body.mode)
    const allowed = (mode: string) =>
        amplitudeModes.has(mode) ||
        momentModes.has(mode) ||
        mode === 'Frequency' ||
        mode === 'Phase'
    if (
        body.inputKind !== 'Scalar' ||
        fromMode === toMode ||
        !allowed(fromMode) ||
        !allowed(toMode)
    )
        throw new Error('Выберите другой поддерживаемый скалярный режим СТД-3300.')
    return {
        ...body,
        mode: toMode,
        scale: null,
        avgCount: 0,
        input: null,
        signalValueType: null,
        synchronization: null,
        warnLimit: 3,
        alarmLimit: 5,
        units: amplitudeModes.has(toMode) ? 'Speed' : 'Unknown',
        ...(amplitudeModes.has(toMode) || momentModes.has(toMode)
            ? {upperFreq: 1000, filterFreq: 2}
            : {}),
    }
}

const directionOrder = {Vert: 1, Horz: 2, Axial: 4}
const kindOrder = {Spectrum: 1, Signal: 2, Scalar: 3}
const scalarModeOrder = {
    Bearing: 20,
    Rms: 21,
    Temp: 22,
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
const unitOrder = {
    Unknown: -1,
    Mv: 0,
    Accel: 1,
    Speed: 2,
    mm: 3,
    Shift: 4,
    G: 7,
    Celsius: 11,
    Defect: 13,
    PhaseDegree: 17,
    AccelPercent: 18,
    SpeedPercent: 19,
    ShiftPercent: 20,
}
const inputOrder = {...unitOrder, PlugAndPlay: 8}
const valueOrder = {Rms: 39, Peak: 40, PeakToPeak: 41}
const syncOrder = {Free: 0, Falling: 1, Rising: 2}

function sourceOrder(body: JsonObject) {
    const ordinal = (value: Json | undefined, table: Record<string, number>) =>
        table[scalarText(value)] ?? Number.MAX_SAFE_INTEGER
    const signal = body.inputKind === 'Signal'
    return [
        Number(body.fulcrumNo ?? 0),
        ordinal(body.direction, directionOrder),
        ordinal(body.inputKind, kindOrder),
        ordinal(
            body.mode,
            signal || body.inputKind === 'Spectrum' ? {Ordinary: 1, Rounded: 2} : scalarModeOrder,
        ),
        ordinal(body.units, unitOrder),
        Number(body.upperFreq ?? 0),
        Number(body.filterFreq ?? 0),
        Number(body.size ?? 0),
        signal ? ordinal(body.signalValueType, valueOrder) : -1,
        signal ? ordinal(body.input, inputOrder) : -1,
        Number(body.avgCount ?? 0),
        signal ? ordinal(body.synchronization, syncOrder) : -1,
    ]
}

/** Восстанавливает порядок CAcsMode::operator<, который API присваивает при правке и удалении. */
export function std3300ExpectedItems(plan: Std3300FunctionPlan) {
    if (plan.command.action === 'add' || plan.command.action === 'add-group') return plan.items
    return plan.items
        .map((item) => ({item, order: sourceOrder(unwrapConfig(item.measurementConfig).body)}))
        .sort((a, b) => {
            const firstChange = a.order.findIndex((value, index) => value !== b.order[index])
            return firstChange === -1 ? 0 : a.order[firstChange]! - b.order[firstChange]!
        })
        .map(({item}, sortOrder) => ({...item, sortOrder}))
}

function matchesStandardGroup(config: JsonObject, scope: StandardGroupScope) {
    const {body} = unwrapConfig(config)
    return (
        body.fulcrumNo === scope.fulcrumNo &&
        (scope.kind === 'fulcrum' || body.direction === scope.direction)
    )
}

/** Проверяет наличие сохранённых функций в ветке, выбранной для штатного заполнения. */
export function std3300StandardGroupOccupied(route: MeasureRoute, scope: StandardGroupScope) {
    return route.items.some(
        ({raw}) =>
            isObject(raw.measurementConfig) &&
            Object.values(raw.measurementConfig).some(
                (body) =>
                    isObject(body) &&
                    body.fulcrumNo === scope.fulcrumNo &&
                    (scope.kind === 'fulcrum' || body.direction === scope.direction),
            ),
    )
}

function standardItems(
    kind: ConfigKind,
    fulcrumNumbers: number[],
    directions: readonly Direction[],
    firstSortOrder: number,
): FunctionItem[] {
    if (
        !fulcrumNumbers.length ||
        fulcrumNumbers.some((no) => !Number.isInteger(no) || no < 1 || no > 1000)
    )
        throw new Error('Для стандартного маршрута нужны номера опор от 1 до 1000.')
    const profiles =
        kind === 'standard'
            ? [
                  {upperFreq: 1000, size: 16384},
                  {upperFreq: 16000, size: 65536},
              ]
            : kind === 'special'
              ? [{upperFreq: 2000, size: 32768}]
              : [{upperFreq: 1000, size: 16384}]
    return fulcrumNumbers
        .flatMap((fulcrumNo) =>
            directions.flatMap((direction) =>
                profiles.map((profile) =>
                    newStd3300MeasurementConfig(
                        {
                            ...newStd3300FormFields(fulcrumNo),
                            direction,
                            filterFreq: 5,
                            ...profile,
                        },
                        kind,
                    ),
                ),
            ),
        )
        .map((measurementConfig, index) => ({
            id: -index - 1,
            enabled: true,
            sortOrder: firstSortOrder + index,
            measurementConfig,
        }))
}

function planGroup(
    base: MeasureRoute,
    command: Extract<Std3300FunctionCommand, {action: 'add-group'}>,
    items: FunctionItem[],
): Std3300FunctionPlan {
    const scope = command.direction
        ? {kind: 'direction' as const, fulcrumNo: command.fulcrumNo, direction: command.direction}
        : {kind: 'fulcrum' as const, fulcrumNo: command.fulcrumNo}
    if (items.some(({measurementConfig}) => matchesStandardGroup(measurementConfig, scope)))
        throw new Error(
            'Замена штатного набора в занятой опоре или направлении СТД-3300 пока недоступна. Выберите свободную опору или направление. Маршрут не изменён.',
        )
    return {
        base,
        command,
        operation: {},
        removedItemIds: [],
        routeRemovalOnEmpty: false,
        items: [
            ...items,
            ...standardItems(
                command.kind,
                [command.fulcrumNo],
                command.direction ? [command.direction] : std3300Directions,
                (items.at(-1)?.sortOrder ?? -1) + 1,
            ),
        ],
    }
}

function planStandardReplacement(
    base: MeasureRoute,
    command: Extract<Std3300FunctionCommand, {action: 'replace-standard'}>,
    items: FunctionItem[],
): Std3300FunctionPlan {
    const {kind, scope} = command
    const replaces = (item: FunctionItem) =>
        scope.kind === 'route' || matchesStandardGroup(item.measurementConfig, scope)
    const retained = items.filter((item) => !replaces(item))
    const fulcrumNumbers =
        scope.kind === 'route' ? scope.fulcrumNumbers.toSorted((a, b) => a - b) : [scope.fulcrumNo]
    const generated = standardItems(
        kind,
        fulcrumNumbers,
        scope.kind === 'direction' ? [scope.direction] : std3300Directions,
        (retained.at(-1)?.sortOrder ?? -1) + 1,
    )
    return {
        base,
        command,
        operation: {
            std3300SemanticRouteStandardReplace: {
                contractVersion: 1,
                expectedExistingSemanticSha256: baseSha(items),
                template: kind,
                scope,
            },
        },
        removedItemIds: items.filter(replaces).map(({id}) => id),
        routeRemovalOnEmpty: false,
        items: [...retained, ...generated],
    }
}

/** Показывает новый состав до штатного сохранения замены ветки. */
export function std3300StandardDraftItems(plan: Std3300FunctionPlan): RouteItem[] {
    const baseItems = new Map(plan.base.items.map((item) => [item.id, item]))
    return std3300ExpectedItems(plan).map((item) => {
        const base = baseItems.get(item.id)
        return base
            ? {...base, sortOrder: item.sortOrder}
            : {
                  ...item,
                  tagAddr: null,
                  measurementConfig: measurementConfigSchema.parse(item.measurementConfig),
                  raw: {...item, tagAddr: null},
              }
    })
}

function planDuplicate(
    base: MeasureRoute,
    command: Extract<Std3300FunctionCommand, {action: 'add'}>,
    items: FunctionItem[],
): Std3300FunctionPlan {
    const key = equalityKey(unwrapConfig(command.measurementConfig).body)
    const keys = items.map((item) => equalityKey(unwrapConfig(item.measurementConfig).body))
    const matches = items.filter((_, index) => keys[index] === key)
    if (matches.length && !command.collisionDecision)
        throw new Std3300DuplicateError(
            'Такая функция уже есть в маршруте. Выберите способ добавления.',
        )
    const replaceItemId =
        matches.length && command.collisionDecision === 'replace' ? matches[0]!.id : null
    const newItem = {
        id: -1,
        enabled: true,
        sortOrder: (items.at(-1)?.sortOrder ?? -1) + 1,
        measurementConfig: command.measurementConfig,
    }
    return {
        base,
        command,
        items: [...items.filter((item) => item.id !== replaceItemId), newItem],
        operation: matches.length
            ? {
                  std3300SemanticDuplicateResolution: {
                      contractVersion: 1,
                      action: command.collisionDecision!,
                      sourceEqualityKey: key,
                      expectedExistingSemanticSha256: std3300RevisionSha256(
                          JSON.stringify(keys.sort()),
                      ),
                      expectedDuplicateMatchCount: matches.length,
                      expectedExistingItemCount: items.length,
                      replaceItemId,
                  },
              }
            : {},
        removedItemIds: replaceItemId === null ? [] : [replaceItemId],
        routeRemovalOnEmpty: false,
    }
}

function planFieldEdit(
    base: MeasureRoute,
    command: Extract<Std3300FunctionCommand, {action: 'edit' | 'change-scalar-mode'}>,
    items: FunctionItem[],
): Std3300FunctionPlan {
    const item = items.find(({id}) => id === command.itemId)
    if (!item) throw new Error('Функция больше недоступна. Обновите маршрут.')
    const old = unwrapConfig(item.measurementConfig)
    const sha = baseSha(items)
    let measurementConfig: JsonObject
    let operation: ServerOperation
    if (command.action === 'change-scalar-mode') {
        measurementConfig = {[old.kind]: transitionScalar(old.body, command.mode)}
        operation = {
            std3300SemanticRouteScalarModeEdit: {
                contractVersion: 1,
                expectedExistingSemanticSha256: sha,
                targetItemId: item.id,
                fromMode: scalarText(old.body.mode),
                toMode: command.mode,
            },
        }
    } else {
        const next = unwrapConfig(command.measurementConfig)
        if (next.kind !== old.kind) throw new Error('При редактировании сохраняется тип маршрута.')
        if (next.body.mode !== old.body.mode && !isConvertedStd3300Function(old.body))
            throw new Error('Смена режима сохранённого сигнала СТД-3300 пока недоступна.')
        measurementConfig = command.measurementConfig
        operation = {
            std3300SemanticRouteMutation: {
                contractVersion: 1,
                action: 'edit-item',
                expectedExistingSemanticSha256: sha,
                targetItemId: item.id,
                targetFulcrumNo: null,
                targetDirection: null,
            },
        }
    }
    return {
        base,
        command,
        items: items.map((row) => (row.id === item.id ? {...row, measurementConfig} : row)),
        operation,
        removedItemIds: [],
        routeRemovalOnEmpty: false,
    }
}

/** Строит полный запрос v5 без изменения других функций маршрута. */
export function buildStd3300FunctionPlan(
    base: MeasureRoute,
    command: Std3300FunctionCommand,
): Std3300FunctionPlan {
    const items = std3300WireItems(base)
    if (command.action === 'add-group') return planGroup(base, command, items)
    if (command.action === 'replace-standard') return planStandardReplacement(base, command, items)
    if (command.action === 'add') return planDuplicate(base, command, items)
    if (command.action === 'edit' || command.action === 'change-scalar-mode')
        return planFieldEdit(base, command, items)

    const removedItemIds = items
        .filter(({id, measurementConfig}) => {
            if (command.action === 'clear') return true
            if (command.action === 'delete') return id === command.itemId
            const {body} = unwrapConfig(measurementConfig)
            return (
                body.fulcrumNo === command.fulcrumNo &&
                (command.action === 'delete-fulcrum' || body.direction === command.direction)
            )
        })
        .map(({id}) => id)
    if (!removedItemIds.length && command.action !== 'clear')
        throw new Error('В выбранной части маршрута больше нет функций. Обновите маршрут.')
    const routeRemovalOnEmpty = removedItemIds.length === items.length
    const operation: SemanticMutation = {
        contractVersion: 1,
        action: 'clear',
        expectedExistingSemanticSha256: baseSha(items),
        targetItemId: null,
        targetFulcrumNo: null,
        targetDirection: null,
    }
    if (!routeRemovalOnEmpty && command.action !== 'clear') {
        if (command.action === 'delete') {
            operation.action = 'delete-item'
            operation.targetItemId = command.itemId
        } else {
            operation.action = command.action
            operation.targetFulcrumNo = command.fulcrumNo
            if (command.action === 'delete-direction') operation.targetDirection = command.direction
        }
    }
    return {
        base,
        command,
        items: items.filter(({id}) => !removedItemIds.includes(id)),
        operation: {std3300SemanticRouteMutation: operation},
        removedItemIds,
        routeRemovalOnEmpty,
    }
}
