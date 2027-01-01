import {z} from 'zod'

import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    RequestContextChangedError,
} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {
    emptyRouteDevices,
    std3300RouteDeviceCode,
    type CreationRepository,
    type RouteModel,
} from '../model/creation'
import {assertSynthesisReadback, creationTemplate, matchesEmptyRouteHeader} from '../utils/creation'
import {deviceTypes, fingerprint} from '../utils/utils'
import {routesRepository} from './routes-repository'
import {
    routeListSchema,
    routeIdSchema,
    routeObjectSchema,
    routeTextSchema,
    synthesisContractSchema,
} from './schemas'

/** Помечает исход записи, который нельзя безопасно повторить без сверки списка маршрутов. */
export class CreationUncertainError extends Error {
    readonly routeId?: number

    constructor(message: string, routeId?: number) {
        super(message)
        this.routeId = routeId
    }
}

/** Читает реальные модели; перечень приборов не дополняется историческими значениями. */
export function parseModels(data: unknown): RouteModel[] {
    const models = parseSchema(routeListSchema, data).map((value): RouteModel => {
        const row = parseSchema(routeObjectSchema, value)
        const id = parseSchema(z.int().nonnegative(), row.id, 'Некорректный ID модели прибора')
        const name = parseSchema(routeTextSchema, row.name)
        const key = name.toUpperCase().replace(/[\s_\-/]/g, '')
        const family =
            key === 'СТД3300' || key === 'STD3300'
                ? 'STD3300'
                : key === 'СТД500' || key === 'STD500'
                  ? 'STD500'
                  : key === 'СТД510' || key === 'STD510'
                    ? 'STD510'
                    : key === 'FALCON' || key === 'ФАЛЬКОН'
                      ? 'FALCON'
                      : null
        return {id, name, family}
    })
    parseSchema(
        z
            .array(z.object({id: z.number()}))
            .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, {
                error: 'Повторяющиеся ID моделей приборов',
            }),
        models,
    )
    return models
}

/** Проверяет именно поддержку создания через универсальный v5, отдельно от редактирования снимков. */
export function parseSynthesisCapabilities(data: unknown): boolean {
    const row = parseSchema(routeObjectSchema, data)
    parseSchema(synthesisContractSchema, row, 'Неподдерживаемый контракт генерации СТД-3300')
    return row.newRouteSynthesisSupported === true
}

/** G1 может вернуть ошибку БД после начала COMMIT, поэтому учитываем только явные отказы до записи. */
function isEmptyHeaderRejection(error: ApiResponseError) {
    return (
        error.message === 'error: db not connected' ||
        error.message === 'ROUTE48_G1_UNSUPPORTED_DEVICE_TYPE' ||
        error.message === 'Неверный или просроченный токен' ||
        error.message === 'Токен не привязан к текущему клиенту' ||
        error.message.startsWith(apiMethods.saveEmptyMeasureRouteHeader)
    )
}

export const creationRepository: CreationRepository = {
    getModels: () =>
        diezApi.request(
            {iface: apiIfaces.deviceModel, method: apiMethods.getList, data: {}},
            parseModels,
        ),
    getStd3300Capabilities: () =>
        diezApi.request(
            {iface: apiIfaces.hub, method: apiMethods.getStd3300FrontendCapabilities, data: {}},
            parseSynthesisCapabilities,
        ),
    createManual: (input, isCurrentSession) =>
        creationRepository.createEmpty(input, isCurrentSession),
    async createEmpty(input, isCurrentSession = () => true) {
        const uid = parseSchema(routeIdSchema, input.uid)
        const name = input.name.trim()
        const {label, code} = emptyRouteDevices[input.family]
        const routeTypeId = parseSchema(routeIdSchema, input.routeTypeId)
        const [models, types, existing] = await Promise.all([
            input.family === 'STD500' ? creationRepository.getModels() : undefined,
            routesRepository.getTypes(),
            routesRepository.getRoutes(uid, isCurrentSession),
        ])
        if (
            input.family === 'STD500' &&
            !models?.some((model) => model.id === input.modelId && model.family === input.family)
        )
            throw new Error(`Модель ${label} отсутствует в справочнике.`)
        const matchingTypes = types.filter((type) => type.id === routeTypeId)
        if (matchingTypes.length !== 1 || !creationTemplate(matchingTypes[0]!.name))
            throw new Error('Вариант маршрута изменился в справочнике. Обновите данные.')
        if (!name) throw new Error('Укажите название нового маршрута.')
        if (
            existing.some(
                (route) =>
                    route.id > 0 &&
                    route.routeTypeId === routeTypeId &&
                    (input.family !== 'STD500' ||
                        route.raw.targetDeviceTypeCode === code ||
                        deviceTypes(route).includes('STD500')),
            )
        )
            throw new Error('Маршрут этого вида уже существует. Откройте его из списка.')

        if (!isCurrentSession()) throw new Error('Рабочая сессия завершилась')
        let result: ReturnType<typeof routeObjectSchema.parse>
        try {
            result = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.saveEmptyMeasureRouteHeader,
                    data: {
                        uid,
                        measureRoute: {
                            id: -1,
                            uid,
                            routeTypeId,
                            name,
                            targetDeviceTypeCode: code,
                            items: [],
                        },
                    },
                },
                (data) => parseSchema(routeObjectSchema, data),
                {isCurrent: isCurrentSession},
            )
        } catch (error) {
            if (error instanceof RequestContextChangedError) throw error
            if (
                error instanceof ApiResponseError &&
                (input.family === 'STD500' || isEmptyHeaderRejection(error))
            )
                throw new Error(`Не удалось создать маршрут ${label}. ${error.message}`, {
                    cause: error,
                })
            throw new CreationUncertainError(
                `Создание маршрута ${label} не подтверждено. Проверьте список перед повтором.`,
            )
        }

        let expectedId: number | undefined
        try {
            const id = parseSchema(routeIdSchema, result.persistedMeasureRouteId)
            const routeMap = parseSchema(routeObjectSchema, result.routeIdMap)
            if (
                result.routeContractVersion !== 5 ||
                result.targetDeviceTypeCode !== code ||
                (input.family !== 'STD500' &&
                    (result.measureRoutesSaved !== 1 ||
                        result.measureRouteItemsSaved !== 0 ||
                        result.saveIsUpload !== false)) ||
                Object.keys(routeMap).length !== 1 ||
                routeMap['-1'] !== id ||
                existing.some((route) => route.id === id)
            )
                throw new Error(`Некорректный отчёт создания маршрута ${label}`)

            expectedId = id
            if (!isCurrentSession()) throw new Error('Контекст создания изменился.')
            const rows = await routesRepository.getRoutes(uid, isCurrentSession)
            const saved = rows.find((route) => route.id === id)
            if (!saved || !matchesEmptyRouteHeader(saved, input))
                throw new Error(`Не совпадает созданный маршрут ${label}`)
            return saved
        } catch {
            throw new CreationUncertainError(
                'Не удалось подтвердить создание маршрута. Проверьте список маршрутов. Повторное создание заблокировано.',
                expectedId,
            )
        }
    },
    async create(input, isCurrentSession = () => true) {
        const [models, types, supported, existing] = await Promise.all([
            creationRepository.getModels(),
            routesRepository.getTypes(),
            creationRepository.getStd3300Capabilities(),
            routesRepository.getRoutes(parseSchema(routeIdSchema, input.uid)),
        ])
        if (
            !supported ||
            !models.some((model) => model.id === input.modelId && model.family === 'STD3300')
        )
            throw new Error('Создание маршрута для выбранной модели не подтверждено.')
        const type = types.find((type) => type.id === input.routeTypeId)
        if (!type || creationTemplate(type.name) !== input.template)
            throw new Error('Вариант маршрута изменился в справочнике. Обновите данные.')
        if (existing.some((route) => route.id > 0 && route.routeTypeId === input.routeTypeId))
            throw new Error('Маршрут этого вида уже существует. Откройте его из списка.')
        const extension = {
            kind: 'STD3300',
            contractVersion: 1,
            config: input.config,
            synthesis: {template: input.template, groups: input.groups},
        }
        if (!isCurrentSession()) throw new Error('Рабочая сессия завершилась')
        let result: ReturnType<typeof routeObjectSchema.parse>
        try {
            result = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.putMeasureRoute,
                    data: {
                        uid: parseSchema(routeIdSchema, input.uid),
                        routeContractVersion: 5,
                        measureRoute: {
                            id: -1,
                            uid: input.uid,
                            routeTypeId: input.routeTypeId,
                            targetDeviceTypeCode: std3300RouteDeviceCode,
                            name: input.name.trim(),
                            items: [],
                            deviceExtension: extension,
                        },
                    },
                },
                (data) => parseSchema(routeObjectSchema, data),
            )
        } catch (error) {
            if (error instanceof ApiResponseError)
                throw new Error(`Не удалось создать маршрут СТД-3300. ${error.message}`, {
                    cause: error,
                })
            throw new CreationUncertainError(
                'Создание не подтверждено. Маршрут мог сохраниться; проверьте список перед повторной отправкой.',
            )
        }
        try {
            if (result.routeContractVersion !== 5 || result.measureRoutesSaved !== 1)
                throw new Error('Некорректный отчёт создания')
            const routeMap = parseSchema(routeObjectSchema, result.routeIdMap)
            const id = parseSchema(routeIdSchema, routeMap['-1'])
            if (Object.keys(routeMap).length !== 1 || existing.some((route) => route.id === id))
                throw new Error('Карта создания ссылается на прежний маршрут')
            const saved = (await routesRepository.getRoutes(input.uid)).find(
                (route) => route.id === id,
            )
            if (
                !saved ||
                saved.name !== input.name.trim() ||
                saved.routeTypeId !== input.routeTypeId ||
                saved.raw.targetDeviceTypeCode !== std3300RouteDeviceCode ||
                saved.raw.deviceSnapshot != null ||
                !saved.items.length ||
                saved.items.length !== result.measureRouteItemsSaved
            )
                throw new Error('Не совпадает созданный маршрут')
            const savedExtension = parseSchema(routeObjectSchema, saved.raw.deviceExtension)
            if (
                savedExtension.kind !== 'STD3300' ||
                savedExtension.contractVersion !== 1 ||
                fingerprint(savedExtension.config) !== fingerprint(input.config)
            )
                throw new Error('Не совпадает приборная конфигурация')
            assertSynthesisReadback(saved, input)
            const itemMap = parseSchema(routeObjectSchema, result.itemIdMap)
            const itemIds = Object.values(itemMap).map((value) => parseSchema(routeIdSchema, value))
            if (
                itemIds.length !== saved.items.length ||
                new Set(itemIds).size !== itemIds.length ||
                Object.keys(itemMap).some((key) => !/^-[1-9]\d*$/.test(key)) ||
                saved.items.some((item) => !itemIds.includes(item.id))
            )
                throw new Error('Некорректная карта ID функций')
            return saved
        } catch {
            throw new CreationUncertainError(
                'Не удалось подтвердить создание маршрута. Проверьте список маршрутов. Повторное создание заблокировано.',
            )
        }
    },
}
