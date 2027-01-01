import {afterEach, expect, test, vi} from 'vitest'

import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    RequestContextChangedError,
} from '@/shared/api'

import {
    routeFunctionEditorRepository as repository,
    RouteFunctionCollisionError,
    RouteFunctionStaleError,
    RouteFunctionUncertainError,
} from '../route-function-editor-repository'

const context = {uid: 12, id: 8}
const code = 22
const sourceSemanticSha256 = 'A'.repeat(64)
const planSemanticSha256 = 'B'.repeat(64)
const source = {
    ...context,
    name: 'СТД-510',
    routeTypeId: 17,
    targetDeviceTypeCode: code,
    deviceSnapshot: null,
}
const item = {
    id: -1,
    tagAddr: 'STD510 F01 Vert',
    deviceId: null,
    devicePath: null,
    enabled: true,
    sortOrder: 0,
    measurementConfig: {standard: {fulcrumNo: 1, filterFreq: 0.5, legacyDeviceTypeField: 22}},
}
const add = {action: 'add', item} as const
const remove = {action: 'delete', itemId: 91} as const
const added = {...source, items: [{...item, id: 91}]}
const contextFields = {uid: 12, measureRouteId: 8, targetDeviceTypeCode: code}

function preview(action: 'add' | 'delete' = 'add') {
    return {
        ...contextFields,
        success: true,
        stage: 'route48-g3c2-function-editor',
        readOnly: true,
        action,
        sourceSemanticSha256,
        planSemanticSha256,
        changedItemId: null,
        addedTemporaryItemId: action === 'add' ? -1 : null,
        removedItemIds: action === 'delete' ? [91] : [],
        routeRemovalOnEmpty: false,
        routeEmptyAfterDelete: action === 'delete',
        plannedMeasureRoute: {...source, items: action === 'add' ? [item] : []},
        deviceIoStarted: false,
    }
}

function acknowledgement(action: 'add' | 'delete' = 'add') {
    return {
        ...contextFields,
        success: true,
        exactReadback: true,
        stage: 'route48-g3c2-function-edit',
        phase: 'apply-readback',
        action,
        sourceSemanticSha256,
        planSemanticSha256,
        persistedItemId: action === 'add' ? 91 : null,
        routeRemovalOnEmpty: false,
        routeEmptyAfterDelete: action === 'delete',
        changedItemId: null,
        removedItemIds: action === 'delete' ? [91] : [],
        addedTemporaryItemId: action === 'add' ? -1 : null,
        apiWriteReturned: true,
        deviceIoStarted: false,
        writeResult: action === 'add' ? {itemIdMap: {'-1': 91}} : {routeDeleted: false},
    }
}

afterEach(() => vi.restoreAllMocks())

test('предпросмотр группового удаления подтверждает состав и отклоняет оставленные ID', async () => {
    const mutation = {action: 'delete-direction', fulcrumNo: 1, direction: 'Vert'} as const
    const response = {...preview('delete'), action: mutation.action, removedItemIds: [91, 92]}
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(response))
    const plan = await repository.preview(context, code, mutation)
    expect(plan.removedItemIds).toEqual([91, 92])
    request.mockImplementationOnce(async (_request, parse) =>
        parse({
            ...response,
            routeRemovalOnEmpty: false,
            routeEmptyAfterDelete: false,
            plannedMeasureRoute: {...source, items: [{...item, id: 91}]},
        }),
    )
    await expect(repository.preview(context, code, mutation)).rejects.toThrow(
        'Предпросмотр не соответствует выбранному действию',
    )
})

test('после таймаута группового удаления сверяет план чтением без повторной записи', async () => {
    const mutation = {action: 'delete-fulcrum', fulcrumNo: 1} as const
    const plannedMeasureRoute = {...source, items: [{...item, id: 92}]}
    const response = {
        ...preview('delete'),
        action: mutation.action,
        removedItemIds: [91],
        routeRemovalOnEmpty: false,
        routeEmptyAfterDelete: false,
        plannedMeasureRoute,
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.previewMeasureRouteFunctionEdit) return parse(response)
        if (method === apiMethods.applyMeasureRouteFunctionEdit) throw new Error('TIMEOUT')
        return parse([plannedMeasureRoute])
    })
    const plan = await repository.preview(context, code, mutation)
    const result = await repository.apply(plan)
    expect(result.route?.items.map(({id}) => id)).toEqual([92])
    expect(
        request.mock.calls.filter(
            ([row]) => row.method === apiMethods.applyMeasureRouteFunctionEdit,
        ),
    ).toHaveLength(1)
    expect(request.mock.calls[1]?.[0].data).toMatchObject({confirmGroupDeletion: true})
})

test('явный отказ базы до записи не блокирует последующие операции', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(preview()))
    const plan = await repository.preview(context, code, add)
    request.mockRejectedValueOnce(new ApiResponseError('ROUTE48_G3C2_DB_UNAVAILABLE'))
    await expect(repository.apply(plan)).rejects.toThrow('Не удалось сохранить изменение')
    expect(request).toHaveBeenCalledTimes(2)
})

test('предпросмотр не пишет, APPLY передаёт оба SHA и сверяет постоянный ID независимым чтением', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.previewMeasureRouteFunctionEdit) return parse(preview())
        if (method === apiMethods.applyMeasureRouteFunctionEdit) return parse(acknowledgement())
        return parse([added])
    })
    const plan = await repository.preview(context, code, add)
    expect(request).toHaveBeenCalledTimes(1)
    expect(plan.plannedMeasureRoute.items[0]?.id).toBe(-1)
    expect(await repository.apply(plan)).toEqual({route: added, functionId: 91})
    expect(request.mock.calls.map(([row]) => row)).toEqual([
        {
            iface: apiIfaces.hub,
            method: apiMethods.previewMeasureRouteFunctionEdit,
            data: {...contextFields, mutation: add},
        },
        {
            iface: apiIfaces.hub,
            method: apiMethods.applyMeasureRouteFunctionEdit,
            data: {
                ...contextFields,
                mutation: add,
                expectedSourceSemanticSha256: sourceSemanticSha256,
                expectedPlanSemanticSha256: planSemanticSha256,
            },
        },
        {iface: apiIfaces.hub, method: apiMethods.getMeasureRoutes, data: {uid: 12, ids: [8]}},
    ])
})

test('различает коллизию при предпросмотре и устаревший план при применении', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockRejectedValueOnce(new ApiResponseError('ROUTE48_G3C2_COLLISION_DECISION_REQUIRED'))
    await expect(repository.preview(context, code, add)).rejects.toBeInstanceOf(
        RouteFunctionCollisionError,
    )
    request.mockImplementationOnce(async (_request, parse) => parse(preview()))
    const plan = await repository.preview(context, code, add)
    request.mockRejectedValueOnce(new ApiResponseError('ROUTE48_G3C2_STALE_SOURCE_SHA'))
    await expect(repository.apply(plan)).rejects.toBeInstanceOf(RouteFunctionStaleError)
    expect(
        request.mock.calls.filter(([row]) => row.method === apiMethods.getMeasureRoutes),
    ).toHaveLength(0)
})

test('объясняет отказ сервера при проверке параметров функции Falcon', async () => {
    vi.spyOn(diezApi, 'request').mockRejectedValueOnce(
        new ApiResponseError('ROUTE48_G3C2_FALCON_SPECTRUM_FREQ_NOT_IN_CPP_EDITOR'),
    )

    await expect(repository.preview(context, 16, add)).rejects.toThrow(
        'Не удалось применить параметры функции Falcon',
    )
})

test.each([
    ['STD510_RAW_INPUT_SCALE', 'Не удалось применить параметры функции СТД-510'],
    ['STD510_SIZE_AVG', 'Не удалось применить параметры функции СТД-510'],
    ['STD510_ROUNDED_UI_PROFILE', 'Не удалось применить параметры функции СТД-510'],
    ['STD510_FREQ_NOT_IN_CPP_EDITOR', 'Не удалось применить параметры функции СТД-510'],
    ['STD510_FILTER_NOT_IN_CPP_EDITOR', 'Не удалось применить параметры функции СТД-510'],
    ['ITEM_NOT_FOUND', 'Функция больше не существует'],
    ['ROUTE_HEADER_DEVICE_MISMATCH_CONVERT_FIRST', 'Маршрут содержит настройки другого прибора'],
    ['FOREIGN_ITEM_CONVERT_FIRST', 'Маршрут содержит настройки другого прибора'],
    ['FULCRUM_POSITIVE_REQUIRED', 'Введите положительный целый номер опоры'],
    ['FULCRUM_INTEGER_REQUIRED', 'Введите положительный целый номер опоры'],
])('переводит отказ предпросмотра %s и сохраняет серверную причину', async (suffix, message) => {
    const cause = new ApiResponseError('ROUTE48_G3C2_' + suffix)
    vi.spyOn(diezApi, 'request').mockRejectedValueOnce(cause)
    await expect(repository.preview(context, code, add)).rejects.toMatchObject({
        message: expect.stringContaining(message),
        cause,
    })
})

test('объясняет явный отказ СТД-510 при применении без неопределённого исхода', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(preview()))
    const plan = await repository.preview(context, code, add)
    const cause = new ApiResponseError('ROUTE48_G3C2_STD510_SIZE_AVG')
    request.mockRejectedValueOnce(cause)
    await expect(repository.apply(plan)).rejects.toMatchObject({
        message: expect.stringContaining('Не удалось применить параметры функции СТД-510'),
        cause,
    })
    expect(request).toHaveBeenCalledTimes(2)
})

test('устаревший ADD с новой коллизией отклоняется даже при совпадающем сохранённом результате', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(preview()))
    request.mockRejectedValueOnce(new ApiResponseError('ROUTE48_G3C2_COLLISION_DECISION_REQUIRED'))
    request.mockImplementationOnce(async (_request, parse) => parse([added]))
    const plan = await repository.preview(context, code, add)
    await expect(repository.apply(plan)).rejects.toBeInstanceOf(RouteFunctionStaleError)
    expect(request).toHaveBeenCalledTimes(2)
})

test('запрос, отменённый до отправки APPLY, не требует сверки записи', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(preview()))
    const cause = new RequestContextChangedError()
    request.mockRejectedValueOnce(cause)
    const plan = await repository.preview(context, code, add)
    await expect(repository.apply(plan)).rejects.toBe(cause)
    expect(request).toHaveBeenCalledTimes(2)
})

test('после потери подтверждения определяет постоянный ID по составу; сверка никогда не повторяет APPLY', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.previewMeasureRouteFunctionEdit) return parse(preview())
        if (method === apiMethods.applyMeasureRouteFunctionEdit)
            throw new Error('Превышено время ожидания')
        return parse([added])
    })
    const plan = await repository.preview(context, code, add)
    expect(await repository.apply(plan)).toEqual({route: added, functionId: 91})
    expect(await repository.reconcile(plan)).toEqual({route: added, functionId: 91})
    expect(
        request.mock.calls.filter(
            ([row]) => row.method === apiMethods.applyMeasureRouteFunctionEdit,
        ),
    ).toHaveLength(1)
})

test('отклоняет другой состав в независимом чтении, даже при успешном ответе APPLY', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.previewMeasureRouteFunctionEdit) return parse(preview())
        if (method === apiMethods.applyMeasureRouteFunctionEdit) return parse(acknowledgement())
        return parse([{...added, items: [{...added.items[0], devicePath: 'Изменено параллельно'}]}])
    })
    const plan = await repository.preview(context, code, add)
    await expect(repository.apply(plan)).rejects.toBeInstanceOf(RouteFunctionUncertainError)
})

test.each([16, 22])(
    'план старого API, удаляющий определение прибора %i, отклоняется до записи',
    async (deviceCode) => {
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
            parse({
                ...preview('delete'),
                targetDeviceTypeCode: deviceCode,
                plannedMeasureRoute: {...source, targetDeviceTypeCode: deviceCode, items: []},
                routeRemovalOnEmpty: true,
                routeEmptyAfterDelete: false,
            }),
        )
        await expect(repository.preview(context, deviceCode as 16 | 22, remove)).rejects.toThrow(
            'Предпросмотр содержит некорректные данные маршрута.',
        )
        expect(request).toHaveBeenCalledTimes(1)
    },
)

test('отклоняет предпросмотр для другого маршрута и некорректный SHA', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) =>
        parse({...preview(), measureRouteId: 9}),
    )
    await expect(repository.preview(context, code, add)).rejects.toThrow(
        'Предпросмотр относится к другому маршруту.',
    )
    request.mockImplementationOnce(async (_request, parse) =>
        parse({...preview(), sourceSemanticSha256: 'bad'}),
    )
    await expect(repository.preview(context, code, add)).rejects.toThrow(
        'Не удалось подготовить предпросмотр.',
    )
    expect(request).toHaveBeenCalledTimes(2)
})

test.each([
    'ROUTE48_G3C2_EMPTY_ROUTE_REFERENCED_BY_DIAGNOSIS_ROUTE',
    'ROUTE48_G3C2_EMPTY_ROUTE_ITEMS_REFERENCED_BY_DIAGNOSIS',
    'Нельзя удалить measure_route_item #91: он используется диагностическим маршрутом.',
])('объясняет отказ из-за ссылки диагностики без повторной записи: %s', async (error) => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(preview('delete')))
    request.mockRejectedValueOnce(new ApiResponseError(error))
    const plan = await repository.preview(context, code, remove)
    await expect(repository.apply(plan)).rejects.toThrow(/используется в расчётном маршруте/u)
    expect(request).toHaveBeenCalledTimes(2)
})

test('после удаления последней функции требуется прочитать прежнее определение с пустым составом', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.previewMeasureRouteFunctionEdit) return parse(preview('delete'))
        if (method === apiMethods.applyMeasureRouteFunctionEdit)
            return parse(acknowledgement('delete'))
        return parse([])
    })
    const plan = await repository.preview(context, code, remove)
    await expect(repository.apply(plan)).rejects.toBeInstanceOf(RouteFunctionUncertainError)
    request.mockImplementationOnce(async (_, parse) => parse([{...source, items: []}]))
    expect((await repository.reconcile(plan)).route).toEqual({...source, items: []})
    expect(
        request.mock.calls.filter(
            ([row]) => row.method === apiMethods.applyMeasureRouteFunctionEdit,
        ),
    ).toHaveLength(1)
})
