import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {
    fullRouteDeleteRepository,
    FullRouteDeleteStaleError,
    FullRouteDeleteUncertainError,
} from '../full-route-delete-repository'

const route = {uid: 12, id: 9}
const metadata = {
    uid: route.uid,
    measureRouteId: route.id,
    success: true,
    stage: 'route48-full-measure-route-delete-v1',
    sourceSemanticSha256: 'a'.repeat(64),
    deviceCommandsSent: [],
    deviceIoStarted: false,
} as const
const preview = {
    ...metadata,
    phase: 'preview',
    readOnly: true,
    routeName: 'Обход',
    routeTypeId: 17,
    targetDeviceTypeCode: 16,
    itemIds: [51, 52],
    itemCount: 2,
    bindingCount: 1,
    diagnosisRouteReferences: [],
    diagnosisRouteItemReferences: [],
    canDelete: true,
    databaseWriteCommandsSent: [],
}
const acknowledgment = {
    ...metadata,
    phase: 'apply-readback',
    deletedRouteId: route.id,
    routeDeleted: true,
    measureRoutesDeleted: 1,
    measureRouteItemsDeleted: preview.itemCount,
    measureRouteDeviceBindingsDeleted: preview.bindingCount,
    apiWriteReturned: true,
    exactReadback: true,
    databaseWriteCommandsSent: ['deleteMeasureRoute'],
    automaticRetryAllowed: false,
    automaticResendAllowed: false,
}

afterEach(() => vi.restoreAllMocks())

test('подтверждает удаление только после сверки отчёта и независимого чтения по ID', async () => {
    const fetch = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        switch (command.method) {
            case apiMethods.previewDeleteMeasureRoute:
                return parse(preview)
            case apiMethods.applyDeleteMeasureRoute:
                return parse(acknowledgment)
            case apiMethods.getMeasureRoutes:
                return parse([])
        }
        throw new Error('Неожиданный метод')
    })
    const current = () => true
    const plan = await fullRouteDeleteRepository.preview(route, current)
    await fullRouteDeleteRepository.apply(plan, current)
    expect(fetch.mock.calls.map(([command]) => command)).toEqual([
        {
            iface: apiIfaces.hub,
            method: apiMethods.previewDeleteMeasureRoute,
            data: {uid: 12, measureRouteId: 9},
        },
        {
            iface: apiIfaces.hub,
            method: apiMethods.applyDeleteMeasureRoute,
            data: {
                uid: 12,
                measureRouteId: 9,
                expectedSourceSemanticSha256: metadata.sourceSemanticSha256,
                confirmation: 'DELETE_MEASURE_ROUTE',
            },
        },
        {
            iface: apiIfaces.hub,
            method: apiMethods.getMeasureRoutes,
            data: {uid: 12, ids: [9]},
        },
    ])
    expect(fetch.mock.calls.every(([, , options]) => options?.isCurrent === current)).toBe(true)
})

test('диагностическая зависимость из предпросмотра исключает отправку APPLY', async () => {
    const fetch = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) =>
            parse({...preview, diagnosisRouteReferences: [77], canDelete: false}),
        )
    const plan = await fullRouteDeleteRepository.preview(route)
    expect(plan.diagnosisRouteReferences).toEqual([77])
    await expect(fullRouteDeleteRepository.apply(plan)).rejects.toThrow(
        /используется в диагностике/,
    )
    expect(fetch).toHaveBeenCalledTimes(1)
})

test.each([
    ['устарел', new ApiResponseError('ROUTE48_DELETE_PREVIEW_STALE'), FullRouteDeleteStaleError],
    ['ответ потерян', new Error('TIMEOUT'), FullRouteDeleteUncertainError],
    [
        'ошибка чтения после записи',
        new ApiResponseError('ROUTE48_DELETE_EXACT_READBACK_FAILED'),
        FullRouteDeleteUncertainError,
    ],
] as const)(
    'при отказе «%s» сверка читает маршрут и не отправляет APPLY повторно',
    async (_, error, type) => {
        const fetch = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
            switch (command.method) {
                case apiMethods.previewDeleteMeasureRoute:
                    return parse(preview)
                case apiMethods.applyDeleteMeasureRoute:
                    throw error
                case apiMethods.getMeasureRoutes:
                    return parse([])
            }
            throw new Error('Неожиданный метод')
        })
        const plan = await fullRouteDeleteRepository.preview(route)
        await expect(fullRouteDeleteRepository.apply(plan)).rejects.toBeInstanceOf(type)
        expect(fetch).toHaveBeenCalledTimes(2)
        await fullRouteDeleteRepository.reconcile(plan)
        expect(fetch.mock.calls.map(([command]) => command.method)).toEqual([
            apiMethods.previewDeleteMeasureRoute,
            apiMethods.applyDeleteMeasureRoute,
            apiMethods.getMeasureRoutes,
        ])
    },
)

test('несовпадение числа удалённых функций оставляет результат неподтверждённым', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) =>
        parse(
            command.method === apiMethods.previewDeleteMeasureRoute
                ? preview
                : {...acknowledgment, measureRouteItemsDeleted: 1},
        ),
    )
    const plan = await fullRouteDeleteRepository.preview(route)
    await expect(fullRouteDeleteRepository.apply(plan)).rejects.toBeInstanceOf(
        FullRouteDeleteUncertainError,
    )
})

const softPreview = {
    ...preview,
    diagnosisRouteReferences: [77],
    diagnosisRouteItemReferences: [51],
    deletionMode: 'logical-tombstone-preserve-history',
    historicalReferencesPreserved: true,
}
const softAcknowledgment = {
    ...acknowledgment,
    deletionMode: 'logical-tombstone-preserve-history',
    routeSoftDeleted: true,
    measureRouteItemsDeleted: 0,
    measureRouteDeviceBindingsDeleted: 0,
    historicalMeasureRouteItemsPreserved: 2,
    diagnosisRouteReferencesPreserved: 1,
    diagnosisRouteItemReferencesPreserved: 1,
    databaseWriteCommandsSent: ['tombstoneMeasureRoutePreservingDiagnosis'],
}

test('удаляет связанный маршрут логически после проверки сохранения и независимого чтения', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.previewDeleteMeasureRoute) return parse(softPreview)
        if (method === apiMethods.applyDeleteMeasureRoute) return parse(softAcknowledgment)
        return parse([])
    })
    const plan = await fullRouteDeleteRepository.preview(route)
    await fullRouteDeleteRepository.apply(plan)
    expect(request.mock.calls.map(([command]) => command.method)).toEqual([
        apiMethods.previewDeleteMeasureRoute,
        apiMethods.applyDeleteMeasureRoute,
        apiMethods.getMeasureRoutes,
    ])
})

test.each([
    {historicalMeasureRouteItemsPreserved: 1},
    {diagnosisRouteReferencesPreserved: 0},
    {measureRouteDeviceBindingsDeleted: 1},
    {routeSoftDeleted: false},
])('не подтверждает неполное сохранение при логическом удалении: %j', async (change) => {
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) =>
        parse(
            method === apiMethods.previewDeleteMeasureRoute
                ? softPreview
                : {...softAcknowledgment, ...change},
        ),
    )
    const plan = await fullRouteDeleteRepository.preview(route)
    await expect(fullRouteDeleteRepository.apply(plan)).rejects.toBeInstanceOf(
        FullRouteDeleteUncertainError,
    )
})

test('отклоняет ссылки с разрешением удаления без подтверждённого логического режима', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({...softPreview, deletionMode: 'physical-delete'}),
    )
    await expect(fullRouteDeleteRepository.preview(route)).rejects.toThrow(
        'Не удалось проверить план удаления маршрута.',
    )
})
