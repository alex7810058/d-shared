import {createHash} from 'node:crypto'

import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {parseRoutes} from '../../../../api/parsers'
import {
    std3300EditorRepository as repository,
    Std3300DuplicateError,
    Std3300StaleError,
    Std3300UncertainError,
} from '../std3300-editor-repository'

const editor = {usedChannels: 1, channelSensitivity1: 99, channelSensitivity2: null}
const header = {
    id: 8,
    uid: 12,
    name: '',
    targetDeviceTypeCode: null,
    routeTypeId: 2,
    routeContractVersion: 5,
    deviceSnapshot: null,
    deviceExtension: {kind: 'STD3300', contractVersion: 1, config: editor},
}
const signal = {
    fulcrumNo: 1,
    direction: 'Vert',
    inputKind: 'Signal',
    mode: 'Ordinary',
    units: 'Accel',
    scale: 'Linear',
    upperFreq: 1000,
    size: 16384,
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
const first = {
    id: 15,
    tagAddr: 'STD3300 Semantic Uid 12 Route 8 Item 15',
    sortOrder: 1,
    enabled: true,
    measurementConfig: {special: signal},
}
const second = {
    ...first,
    id: 9,
    tagAddr: 'STD3300 Semantic Uid 12 Route 8 Item 9',
    sortOrder: 0,
    enabled: false,
    measurementConfig: {special: {...signal, direction: 'Horz', fulcrumNo: 2}},
}
const route = {...header, items: [second, first]}
const base = parseRoutes([route], header.uid)[0]!
const edit = {
    action: 'edit',
    itemId: first.id,
    measurementConfig: {special: {...signal, warnLimit: 21}},
} as const
const acknowledgement = {
    routeContractVersion: 5,
    measureRoutesSaved: 1,
    measureRouteItemsSaved: 2,
    measureRouteItemsDeleted: 0,
    routeIdMap: null,
    itemIdMap: null,
}

afterEach(() => vi.restoreAllMocks())

test.each([
    ['standard', 6],
    ['special', 3],
    ['rms', 3],
] as const)('добавляет штатную опору %s одним v5 без изменения соседей', async (kind, count) => {
    const request = vi.spyOn(diezApi, 'request')
    const plan = await repository.plan(base, {action: 'add-group', kind, fulcrumNo: 77})
    expect(plan.items.slice(0, 2)).toEqual([
        {id: 9, enabled: false, sortOrder: 0, measurementConfig: second.measurementConfig},
        {id: 15, enabled: true, sortOrder: 1, measurementConfig: first.measurementConfig},
    ])
    const added = plan.items.slice(2)
    expect(added).toHaveLength(count)
    expect(added.map((item) => item.id)).toEqual(Array.from({length: count}, (_, i) => -i - 1))
    expect(added.map((item) => item.measurementConfig[kind])).toEqual(
        (['Horz', 'Vert', 'Axial'] as const).flatMap((direction) =>
            (kind === 'standard'
                ? [
                      [1000, 16384],
                      [16000, 65536],
                  ]
                : kind === 'special'
                  ? [[2000, 32768]]
                  : [[1000, 16384]]
            ).map(([upperFreq, size]) => ({...signal, fulcrumNo: 77, direction, upperFreq, size})),
        ),
    )
    const savedItems = plan.items.map((item) => ({
        ...item,
        id: item.id < 0 ? 100 - item.id : item.id,
        tagAddr: String(item.id),
    }))
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse({
            ...acknowledgement,
            measureRouteItemsSaved: count + 2,
            itemIdMap: Object.fromEntries(added.map(({id}) => [id, 100 - id])),
        }),
    )
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...route, items: savedItems}]),
    )
    expect(await repository.apply(plan)).toMatchObject({route: {id: 8}, functionId: 101})
    expect(request.mock.calls[1]?.[0].data).toEqual({
        uid: 12,
        routeContractVersion: 5,
        measureRoute: {
            id: 8,
            uid: 12,
            routeTypeId: 2,
            deviceExtension: header.deviceExtension,
            items: plan.items,
        },
    })
})

test('штатное направление использует контекст и не заменяет занятую группу', async () => {
    const request = vi.spyOn(diezApi, 'request')
    const plan = await repository.plan(base, {
        action: 'add-group',
        kind: 'standard',
        fulcrumNo: 1,
        direction: 'Axial',
    })
    expect(plan.items.slice(2).map(({measurementConfig}) => measurementConfig.standard)).toEqual([
        {...signal, direction: 'Axial'},
        {...signal, direction: 'Axial', upperFreq: 16000, size: 65536},
    ])
    await expect(
        repository.plan(base, {
            action: 'add-group',
            kind: 'standard',
            fulcrumNo: 1,
            direction: 'Vert',
        }),
    ).rejects.toThrow('Замена штатного набора')
    await expect(
        repository.plan(base, {action: 'add-group', kind: 'rms', fulcrumNo: 2}),
    ).rejects.toThrow('Замена штатного набора')
    expect(request).not.toHaveBeenCalled()
})

test('не повторяет запись группы после неопределённого ответа и сверяет все новые функции', async () => {
    const plan = await repository.plan(base, {action: 'add-group', kind: 'standard', fulcrumNo: 77})
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockRejectedValueOnce(new Error('Таймаут'))
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    await expect(repository.apply(plan)).rejects.toBeInstanceOf(Std3300UncertainError)
    const result = {
        ...route,
        items: plan.items.map((item) => ({
            ...item,
            id: item.id < 0 ? 100 - item.id : item.id,
            tagAddr: String(item.id),
        })),
    }
    request.mockImplementationOnce(async (_request, parse) => parse([result]))
    expect(await repository.reconcile(plan)).toMatchObject({route: {id: 8}, functionId: 101})
    expect(
        request.mock.calls.filter(([request]) => request.method === apiMethods.putMeasureRoute),
    ).toHaveLength(1)
})

test('проверяет исходный состав, сохраняет поля одной функции и читает канонический порядок', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockImplementationOnce(async (_request, parse) => parse(acknowledgement))
    request.mockImplementationOnce(async (_request, parse) =>
        parse([
            {
                ...header,
                items: [
                    {...first, sortOrder: 0, measurementConfig: edit.measurementConfig},
                    {...second, sortOrder: 1},
                ],
            },
        ]),
    )

    const plan = await repository.plan(base, edit)
    expect(await repository.apply(plan)).toMatchObject({route: {id: 8}, functionId: 15})

    const stable = (body: Record<string, unknown>) =>
        JSON.stringify(
            Object.fromEntries(
                Object.keys(body)
                    .sort()
                    .map((key) => [key, body[key]]),
            ),
        )
    const sha = createHash('sha256')
        .update(
            `9|0|{"special":${stable(second.measurementConfig.special)}}\n15|1|{"special":${stable(signal)}}`,
        )
        .digest('hex')
        .toUpperCase()
    expect(request.mock.calls[1]?.[0]).toEqual({
        iface: apiIfaces.hub,
        method: apiMethods.putMeasureRoute,
        data: {
            uid: 12,
            routeContractVersion: 5,
            std3300SemanticRouteMutation: {
                contractVersion: 1,
                action: 'edit-item',
                targetItemId: 15,
                targetFulcrumNo: null,
                targetDirection: null,
                expectedExistingSemanticSha256: sha,
            },
            measureRoute: {
                id: 8,
                uid: 12,
                name: '',
                routeTypeId: 2,
                deviceExtension: header.deviceExtension,
                items: [
                    {
                        id: 9,
                        enabled: false,
                        sortOrder: 0,
                        measurementConfig: second.measurementConfig,
                    },
                    {
                        id: 15,
                        enabled: true,
                        sortOrder: 1,
                        measurementConfig: edit.measurementConfig,
                    },
                ],
            },
        },
    })
})

test('при удалении последней функции отправляет clear и проверяет отсутствие маршрута', async () => {
    const last = {...route, items: [first]}
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([last]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse({
            ...acknowledgement,
            routeDeleted: true,
            measureRoutesDeleted: 1,
            measureRoutesSaved: 0,
            measureRouteItemsSaved: 0,
            measureRouteItemsDeleted: 1,
        }),
    )
    request.mockImplementationOnce(async (_request, parse) => parse([]))

    const plan = await repository.plan(parseRoutes([last], 12)[0]!, {action: 'delete', itemId: 15})
    expect(plan).toMatchObject({removedItemIds: [15], routeRemovalOnEmpty: true})
    expect(await repository.apply(plan)).toEqual({route: null, functionId: null})
    expect(request.mock.calls[1]?.[0].data).toMatchObject({
        std3300SemanticRouteMutation: {
            action: 'clear',
            targetItemId: null,
            targetFulcrumNo: null,
            targetDirection: null,
        },
        measureRoute: {items: []},
    })
})

test('совпадение требует выбора, а новая функция добавляется без разрешения коллизии', async () => {
    const request = vi.spyOn(diezApi, 'request')
    await expect(
        repository.plan(base, {action: 'add', measurementConfig: {standard: signal}}),
    ).rejects.toBeInstanceOf(Std3300DuplicateError)
    await expect(
        repository.plan(base, {
            action: 'add',
            measurementConfig: {standard: {...signal, upperFreq: 500}},
        }),
    ).resolves.toMatchObject({
        operation: {},
        items: expect.arrayContaining([expect.objectContaining({id: -1})]),
    })
    expect(request).not.toHaveBeenCalled()
})

test('добавляет подтверждённый дубликат и проверяет сохранённый постоянный идентификатор', async () => {
    const newItem = {...first, id: 63, sortOrder: 2}
    newItem.tagAddr = 'STD3300 Semantic Uid 12 Route 8 Item 63'
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse({...acknowledgement, measureRouteItemsSaved: 3, itemIdMap: {'-1': 63}}),
    )
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...route, items: [...route.items, newItem]}]),
    )
    const plan = await repository.plan(base, {
        action: 'add',
        collisionDecision: 'allow-duplicate',
        measurementConfig: first.measurementConfig,
    })
    expect(await repository.apply(plan)).toMatchObject({route: {id: 8}, functionId: 63})
    expect(request.mock.calls[1]?.[0].data).toMatchObject({
        std3300SemanticDuplicateResolution: {
            action: 'allow-duplicate',
            expectedDuplicateMatchCount: 1,
            expectedExistingItemCount: 2,
            replaceItemId: null,
            expectedExistingSemanticSha256: expect.stringMatching(/^[A-F\d]{64}$/),
        },
    })
})

test('сохраняет новую комбинацию параметров и проверяет постоянный ID', async () => {
    const measurementConfig = {standard: {...signal, upperFreq: 500}}
    const newItem = {...first, id: 63, sortOrder: 2, measurementConfig}
    newItem.tagAddr = 'STD3300 Semantic Uid 12 Route 8 Item 63'
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse({...acknowledgement, measureRouteItemsSaved: 3, itemIdMap: {'-1': 63}}),
    )
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...route, items: [...route.items, newItem]}]),
    )
    const plan = await repository.plan(base, {action: 'add', measurementConfig})
    expect(await repository.apply(plan)).toMatchObject({route: {id: 8}, functionId: 63})
    expect(request.mock.calls[1]?.[0].data).not.toHaveProperty('std3300SemanticDuplicateResolution')
})

test('не пишет по устаревшему плану', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_request, parse) =>
            parse([{...route, name: 'Изменено другим клиентом'}]),
        )
    const plan = await repository.plan(base, edit)
    await expect(repository.apply(plan)).rejects.toBeInstanceOf(Std3300StaleError)
    expect(request).toHaveBeenCalledTimes(1)
})

test('смена скалярного режима отдельно применяет настройки Legacy и сохраняет скрытый размер', async () => {
    const body = {
        deviceType: 'STD3300',
        inputKind: 'Scalar',
        unitChannelNo: null,
        fulcrumNo: 1,
        direction: 'Vert',
        mode: 'WavePeak',
        units: 'Accel',
        size: 16384,
        upperFreq: 500,
        filterFreq: 10,
        warnLimit: 4,
        alarmLimit: 6,
        frequencyComment: 'наследуемый комментарий',
    }
    const scalar = {...first, measurementConfig: {rms: body}}
    const next = {
        ...body,
        mode: 'Frequency',
        units: 'Unknown',
        scale: null,
        avgCount: 0,
        input: null,
        signalValueType: null,
        synchronization: null,
        warnLimit: 3,
        alarmLimit: 5,
    }
    const scalarRoute = {...route, items: [second, scalar]}
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([scalarRoute]))
    request.mockImplementationOnce(async (_request, parse) => parse(acknowledgement))
    request.mockImplementationOnce(async (_request, parse) =>
        parse([
            {
                ...header,
                items: [
                    {...scalar, sortOrder: 0, measurementConfig: {rms: next}},
                    {...second, sortOrder: 1},
                ],
            },
        ]),
    )

    const plan = await repository.plan(parseRoutes([scalarRoute], 12)[0]!, {
        action: 'change-scalar-mode',
        itemId: 15,
        mode: 'Frequency',
    })
    expect(await repository.apply(plan)).toMatchObject({route: {id: 8}, functionId: 15})
    expect(request.mock.calls[1]?.[0].data).toMatchObject({
        std3300SemanticRouteScalarModeEdit: {
            targetItemId: 15,
            fromMode: 'WavePeak',
            toMode: 'Frequency',
        },
        measureRoute: {
            items: [
                expect.objectContaining({id: 9}),
                {id: 15, enabled: true, sortOrder: 1, measurementConfig: {rms: next}},
            ],
        },
    })
})

test('удаление направления ограничено функциями выбранной опоры', async () => {
    const third = {
        ...first,
        id: 18,
        sortOrder: 2,
        measurementConfig: {special: {...signal, fulcrumNo: 2}},
    }
    const scopedRoute = {...route, items: [second, first, third]}
    const plan = await repository.plan(parseRoutes([scopedRoute], 12)[0]!, {
        action: 'delete-direction',
        fulcrumNo: 2,
        direction: 'Vert',
    })
    expect(plan).toMatchObject({
        removedItemIds: [18],
        routeRemovalOnEmpty: false,
        operation: {
            std3300SemanticRouteMutation: {
                action: 'delete-direction',
                targetFulcrumNo: 2,
                targetDirection: 'Vert',
            },
        },
        items: [expect.objectContaining({id: 9}), expect.objectContaining({id: 15})],
    })
})

test('показывает ссылочную причину отказа без проверки неподтверждённой записи', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockRejectedValueOnce(
        new ApiResponseError(
            'Нельзя удалить measure_route_item #15: он используется диагностическим маршрутом.',
        ),
    )
    const plan = await repository.plan(base, {action: 'delete', itemId: 15})
    await expect(repository.apply(plan)).rejects.toThrow('используется в расчётном маршруте')
    expect(request).toHaveBeenCalledTimes(2)
})

test('после таймаута не повторяет запись и принимает только подтверждённое повторным чтением изменение', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    request.mockRejectedValueOnce(new Error('Превышено время ожидания'))
    request.mockImplementationOnce(async (_request, parse) => parse([route]))
    const plan = await repository.plan(base, edit)
    await expect(repository.apply(plan)).rejects.toBeInstanceOf(Std3300UncertainError)
    request.mockImplementationOnce(async (_request, parse) =>
        parse([
            {
                ...header,
                items: [
                    {...first, sortOrder: 0, measurementConfig: edit.measurementConfig},
                    {...second, sortOrder: 1},
                ],
            },
        ]),
    )
    expect(await repository.reconcile(plan)).toMatchObject({functionId: 15})
    expect(
        request.mock.calls.filter(([row]) => row.method === apiMethods.putMeasureRoute),
    ).toHaveLength(1)
})

test('при логическом удалении последней функции СТД-3300 подтверждает сохранение истории', async () => {
    const last = {...route, items: [first]}
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([last]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse({
            ...acknowledgement,
            routeDeleted: true,
            routeSoftDeleted: true,
            measureRoutesDeleted: 1,
            measureRoutesSaved: 0,
            measureRouteItemsSaved: 0,
            measureRouteItemsDeleted: 0,
            measureRouteDeviceBindingsDeleted: 0,
            historicalMeasureRouteItemsPreserved: 1,
            diagnosisRouteReferencesPreserved: 1,
            diagnosisRouteItemReferencesPreserved: 0,
        }),
    )
    request.mockImplementationOnce(async (_request, parse) => parse([]))
    const plan = await repository.plan(parseRoutes([last], 12)[0]!, {action: 'delete', itemId: 15})
    expect(await repository.apply(plan)).toEqual({route: null, functionId: null})
    expect(request).toHaveBeenCalledTimes(3)
})

test('сверка после потери ответа V5 не подтверждает сохранность диагностических связей', async () => {
    const diagnostic = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const last = {...route, items: [first]}
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([last]))
    request.mockRejectedValueOnce(new Error('TIMEOUT'))
    request.mockImplementationOnce(async (_request, parse) => parse([]))
    const plan = await repository.plan(parseRoutes([last], 12)[0]!, {action: 'delete', itemId: 15})
    expect(await repository.apply(plan)).toEqual({
        route: null,
        functionId: null,
        historyUnconfirmed: true,
    })
    expect(diagnostic).toHaveBeenCalledWith(
        expect.stringContaining('диагностической истории'),
        expect.objectContaining({message: 'TIMEOUT'}),
    )
})

test('сверка V5 после некорректного подтверждения истории не объявляет её сохранённой', async () => {
    const last = {...route, items: [first]}
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([last]))
    request.mockImplementationOnce(async (_request, parse) =>
        parse({
            ...acknowledgement,
            routeDeleted: true,
            routeSoftDeleted: true,
            measureRoutesDeleted: 1,
            measureRoutesSaved: 0,
            measureRouteItemsSaved: 0,
            measureRouteItemsDeleted: 0,
            measureRouteDeviceBindingsDeleted: 0,
            historicalMeasureRouteItemsPreserved: 0,
            diagnosisRouteReferencesPreserved: 1,
            diagnosisRouteItemReferencesPreserved: 0,
        }),
    )
    request.mockImplementationOnce(async (_request, parse) => parse([]))
    const plan = await repository.plan(parseRoutes([last], 12)[0]!, {action: 'delete', itemId: 15})
    expect(await repository.apply(plan)).toEqual({
        route: null,
        functionId: null,
        historyUnconfirmed: true,
    })
})
