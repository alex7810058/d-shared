import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {
    routeConversionRepository,
    RouteConversionStaleError,
    RouteConversionUncertainError,
} from '../route-conversion-repository'

const route = {
    id: 8,
    uid: 12,
    routeTypeId: 17,
    name: 'Обход',
    targetDeviceTypeCode: 22,
    deviceSnapshot: null,
    items: [
        {
            id: 91,
            tagAddr: '91',
            enabled: true,
            sortOrder: 0,
            measurementConfig: {
                standard: {
                    deviceType: 'STD510',
                    inputKind: 'Signal',
                    mode: 'Ordinary',
                    fulcrumNo: 1,
                    direction: 'Vert',
                },
            },
        },
    ],
}
const plan = {
    success: true,
    stage: 'route48-g3-source-preview',
    readOnly: true,
    uid: 12,
    measureRouteId: 8,
    targetDeviceTypeCode: 22 as const,
    sourceState: 'ForeignDefined',
    sourceItemCount: 2,
    plannedItemCount: 1,
    removedItemIds: [92],
    removedHeaderFields: ['std3300Editor'],
    sourceSemanticSha256: 'A'.repeat(64),
    planSemanticSha256: 'B'.repeat(64),
    plannedMeasureRoute: route,
    deviceIoStarted: false,
}

afterEach(() => vi.restoreAllMocks())

test('объясняет Already без запуска записи и сверки несуществующего изменения заголовка', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_request, parse) => parse({...plan, sourceState: 'Already'}))
    await expect(routeConversionRepository.preview(route, 22)).rejects.toThrow(
        'Функции уже соответствуют выбранному прибору',
    )
    expect(request).toHaveBeenCalledTimes(1)
})

test('передаёт оба SHA и подтверждение, затем независимо читает преобразованный маршрут', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(plan))
    const preview = await routeConversionRepository.preview(route, 22)
    request.mockImplementationOnce(async (_request, parse) => parse({success: true}))
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...route, routeContractVersion: 5}]),
    )
    expect((await routeConversionRepository.apply(preview, true)).id).toBe(8)
    expect(request.mock.calls[1]![0]).toMatchObject({
        method: apiMethods.applyMeasureRouteDeviceConversion,
        data: {
            expectedSourceSemanticSha256: plan.sourceSemanticSha256,
            expectedPlanSemanticSha256: plan.planSemanticSha256,
            confirmForeignDeviceConversion: true,
        },
    })
    expect(request.mock.calls[2]![0].method).toBe(apiMethods.getMeasureRoutes)
})

test('устаревший план не запускает повторную запись', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(plan))
    const preview = await routeConversionRepository.preview(route, 22)
    request.mockRejectedValueOnce(new ApiResponseError('ROUTE48_G3B_PREVIEW_STALE'))
    await expect(routeConversionRepository.apply(preview, true)).rejects.toBeInstanceOf(
        RouteConversionStaleError,
    )
    expect(request).toHaveBeenCalledTimes(2)
})

test('после таймаута повторяет только чтение и блокирует неподтверждённый состав', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(plan))
    const preview = await routeConversionRepository.preview(route, 22)
    request.mockRejectedValueOnce(new Error('TIMEOUT'))
    request.mockImplementationOnce(async (_request, parse) => parse([{...route, items: []}]))
    await expect(routeConversionRepository.apply(preview, true)).rejects.toBeInstanceOf(
        RouteConversionUncertainError,
    )
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...route, routeContractVersion: 5}]),
    )
    await expect(routeConversionRepository.reconcile(preview)).resolves.toMatchObject({id: 8})
    expect(
        request.mock.calls.filter(
            ([call]) => call.method === apiMethods.applyMeasureRouteDeviceConversion,
        ),
    ).toHaveLength(1)
})

test('отклоняет предпросмотр другого определения', async () => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_request, parse) =>
        parse({...plan, measureRouteId: 9}),
    )
    await expect(routeConversionRepository.preview(route, 22)).rejects.toThrow('другому маршруту')
})

test('сверяет запись независимо после ошибки чтения внутри APPLY', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(plan))
    const preview = await routeConversionRepository.preview(route, 22)
    request.mockRejectedValueOnce(new ApiResponseError('Ошибка чтения после записи'))
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...route, routeContractVersion: 5}]),
    )
    await expect(routeConversionRepository.apply(preview, true)).resolves.toMatchObject({id: 8})
    expect(request.mock.calls.map(([row]) => row.method)).toEqual([
        apiMethods.previewMeasureRouteDeviceConversion,
        apiMethods.applyMeasureRouteDeviceConversion,
        apiMethods.getMeasureRoutes,
        apiMethods.getMeasureRoutes,
    ])
})

test('ошибка APPLY не подтверждает функцию с отличающимися вложенными настройками', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(plan))
    const preview = await routeConversionRepository.preview(route, 22)
    request.mockRejectedValueOnce(new ApiResponseError('Ошибка чтения после записи'))
    const different = structuredClone(route)
    different.items[0]!.measurementConfig.standard.mode = 'Rounded'
    request.mockImplementationOnce(async (_request, parse) => parse([different]))
    await expect(routeConversionRepository.apply(preview, true)).rejects.toBeInstanceOf(
        RouteConversionUncertainError,
    )
    expect(request.mock.calls[2]![0].method).toBe(apiMethods.getMeasureRoutes)
})

test('не подтверждает предпросмотр для другого вида маршрута', async () => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_request, parse) =>
        parse({...plan, plannedMeasureRoute: {...route, routeTypeId: 19}}),
    )
    await expect(routeConversionRepository.preview(route, 22)).rejects.toThrow('другому маршруту')
})

test('проверяет выбранный контекст в момент отправки APPLY', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(plan))
    const preview = await routeConversionRepository.preview(route, 22)
    const current = vi.fn<() => boolean>().mockReturnValue(true)
    request.mockImplementationOnce(async (_request, parse) => parse({success: true}))
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...route, routeContractVersion: 5}]),
    )
    await routeConversionRepository.apply(preview, true, current)
    expect(request.mock.calls[1]![2]).toEqual({isCurrent: current})
})

test('объясняет отказ при ссылке из диагностического маршрута без сверки записи', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse(plan))
    const preview = await routeConversionRepository.preview(route, 22)
    request.mockRejectedValueOnce(
        new ApiResponseError(
            'Не удалось сохранить measure_route: Нельзя удалить measure_route_item #92: он используется диагностическим маршрутом.',
        ),
    )
    await expect(routeConversionRepository.apply(preview, true)).rejects.toThrow(
        'Функция используется в расчётном маршруте',
    )
    expect(request).toHaveBeenCalledTimes(2)
})

test.each([16, 18, 21, 22] as const)(
    'использует код выбранного прибора %s в самом плане и записи',
    async (code) => {
        const config = {usedChannels: 1, channelSensitivity1: 100, channelSensitivity2: 100}
        const converted = {
            ...route,
            targetDeviceTypeCode: code,
            ...(code === 18 && {std3300Editor: config}),
        }
        const request = vi.spyOn(diezApi, 'request')
        request.mockImplementationOnce(async (_request, parse) =>
            parse({...plan, targetDeviceTypeCode: code, plannedMeasureRoute: converted}),
        )
        const preview = await routeConversionRepository.preview(route, code)
        request.mockImplementationOnce(async (_request, parse) => parse({success: true}))
        request.mockImplementationOnce(async (_request, parse) =>
            parse([
                {
                    ...converted,
                    items: converted.items.map((item) => ({
                        ...item,
                        deviceId: null,
                        devicePath: null,
                    })),
                },
            ]),
        )
        request.mockImplementationOnce(async (_request, parse) =>
            parse([
                {
                    ...route,
                    targetDeviceTypeCode: code,
                    routeContractVersion: 5,
                    ...(code === 18 && {
                        deviceExtension: {kind: 'STD3300', contractVersion: 1, config},
                    }),
                },
            ]),
        )
        const result = await routeConversionRepository.apply(preview, true)
        expect(result.raw.deviceExtension?.config).toEqual(code === 18 ? config : undefined)
        expect(result.raw.targetDeviceTypeCode).toBe(code)
        expect(result.raw.items).toEqual(route.items)
        expect(request.mock.calls[3]![0].data).toMatchObject({routeContractVersion: 5})
        expect(request.mock.calls.slice(0, 2).map(([input]) => input.data)).toMatchObject([
            {targetDeviceTypeCode: code},
            {targetDeviceTypeCode: code},
        ])
    },
)
