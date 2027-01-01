import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {saveCalculationChange, saveStd500CalculationDeletions} from './std500-calculation-change'

const ids = {uid: 12, measureRouteId: 8, diagnosticRouteId: 22, itemId: 701}
const config = {
    standard: {
        fulcrumNo: 1,
        direction: 'Vert',
        inputKind: 'Spectrum',
        mode: 'Ordinary',
        size: 1600,
        upperFreq: 1000,
        avgCount: 4,
        units: 'Accel',
        deviceType: 'AudioCard',
    },
}
const identity = {...ids, expectedDiagnosisConfig: config}
const diagnostic = {
    uid: 12,
    id: 22,
    name: 'Расчёт',
    std500CalculationStandard: true,
    measureRouteId: 8,
    routeContractVersion: 5,
}
const {uid, measureRouteId, diagnosticRouteId} = ids
const target = {uid, measureRouteId, diagnosticRouteId}
const deletes = [701, 702].map((itemId) => ({
    itemId,
    expectedDiagnosisConfig: config,
    diagnosisConfig: null,
}))
const deletedItems = [
    {itemId: 701, status: 'deleted'},
    {itemId: 702, status: 'deleted'},
]

afterEach(() => vi.restoreAllMocks())

test('после удаления одной функции перечитывает оставшуюся функцию с прежним ID', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (r, parse) =>
            parse(
                r.method === apiMethods.deleteStd500CalculationFunction
                    ? {...ids, status: 'deleted', routeDeleted: false}
                    : [{...diagnostic, items: [{id: 702, diagnosisConfig: config}]}],
            ),
        )
    const result = await saveCalculationChange(
        {...identity, diagnosisConfig: null},
        'check',
        () => true,
    )
    expect(result).toMatchObject({status: 'complete', route: {id: 22, items: [{id: 702}]}})
    expect(request.mock.calls[0]![0].data).toEqual(identity)
})

test('отклоняет несовпадение сохранённой ссылки на добавленный сигнал', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (r, parse) =>
        parse(
            r.method === apiMethods.editStd500CalculationFunction
                ? {
                      ...ids,
                      status: 'saved',
                      routeDeleted: false,
                      diagnosisConfig: config,
                      sourceMeasureItemId: 80,
                  }
                : [
                      {
                          ...diagnostic,
                          items: [{id: 701, diagnosisConfig: config, sourceMeasureItemId: 81}],
                      },
                  ],
        ),
    )
    await expect(
        saveCalculationChange({...identity, diagnosisConfig: config}, 'addSignal', () => true),
    ).rejects.toThrow('связь функции')
    expect(request.mock.calls[0]![0].data).toMatchObject({addCoveringSignal: true})
})

test('удаляет группу одним запросом и перечитывает оставшуюся функцию', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_request, parse) =>
            parse({...target, status: 'saved', routeDeleted: false, changes: deletedItems}),
        )
        .mockImplementationOnce(async (_request, parse) =>
            parse([{...diagnostic, items: [{id: 703, diagnosisConfig: config}]}]),
        )

    await expect(
        saveStd500CalculationDeletions(target, deletes, () => true),
    ).resolves.toMatchObject({status: 'complete', route: {id: 22, items: [{id: 703}]}})
    expect(request.mock.calls.map(([r]) => r)).toEqual([
        {
            iface: apiIfaces.diaes,
            method: 'deleteStd500CalculationFunctions',
            data: {...target, changes: deletes},
        },
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosticRoutes,
            data: {uid: 12, ids: [22], routeContractVersion: 5},
        },
    ])
})

test('подтверждает удаление маршрута при удалении последней группы', async () => {
    vi.spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_request, parse) =>
            parse({...target, status: 'saved', routeDeleted: true, changes: deletedItems}),
        )
        .mockImplementationOnce(async (_request, parse) => parse([]))

    await expect(saveStd500CalculationDeletions(target, deletes, () => true)).resolves.toEqual({
        status: 'complete',
        route: undefined,
    })
})

test('отклоняет ответ об удалении с повторяющимся ID', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_request, parse) =>
        parse({
            ...target,
            status: 'saved',
            routeDeleted: false,
            changes: [deletedItems[0], deletedItems[0]],
        }),
    )

    await expect(saveStd500CalculationDeletions(target, deletes, () => true)).rejects.toThrow(
        'Неожиданный ответ',
    )
    expect(request).toHaveBeenCalledTimes(1)
})

test('отклоняет удаление группы, если перечитывание вернуло удалённую функцию', async () => {
    vi.spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_request, parse) =>
            parse({...target, status: 'saved', routeDeleted: false, changes: deletedItems}),
        )
        .mockImplementationOnce(async (_request, parse) =>
            parse([{...diagnostic, items: [{id: 702, diagnosisConfig: config}]}]),
        )

    await expect(saveStd500CalculationDeletions(target, deletes, () => true)).rejects.toThrow(
        'Повторное чтение не подтвердило удаление',
    )
})

test('после сбоя повторяет запись, если все исходные функции сохранились без правок', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_request, parse) =>
            parse([
                {
                    ...diagnostic,
                    items: [701, 702, 703].map((id) => ({id, diagnosisConfig: config})),
                },
            ]),
        )
        .mockImplementationOnce(async (_request, parse) =>
            parse({...target, status: 'saved', routeDeleted: false, changes: deletedItems}),
        )
        .mockImplementationOnce(async (_request, parse) =>
            parse([{...diagnostic, items: [{id: 703, diagnosisConfig: config}]}]),
        )

    await expect(
        saveStd500CalculationDeletions(target, deletes, () => true, {coversBaseline: false}),
    ).resolves.toMatchObject({status: 'complete', route: {id: 22, items: [{id: 703}]}})
    expect(request.mock.calls.map(([r]) => r.method)).toEqual([
        apiMethods.getDiagnosticRoutes,
        apiMethods.deleteStd500CalculationFunctions,
        apiMethods.getDiagnosticRoutes,
    ])
})

test.each([
    [
        'удалена часть выбранных функций',
        [{...diagnostic, items: [{id: 702, diagnosisConfig: config}]}],
    ],
    [
        'изменилась конфигурация выбранной функции',
        [
            {
                ...diagnostic,
                items: [
                    {id: 701, diagnosisConfig: config},
                    {id: 702, diagnosisConfig: {standard: {...config.standard, avgCount: 8}}},
                ],
            },
        ],
    ],
    ['изменилась привязка маршрута', [{...diagnostic, measureRouteId: 9, items: []}]],
    ['изменилась модель прибора', [{...diagnostic, std510CalculationStandard: true, items: []}]],
    ['ненаблюдаемое удаление маршрута при частичном черновике', []],
])('при повторе сохранения сообщает о конфликте: %s', async (_title, routes) => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_request, parse) => parse(routes))

    await expect(
        saveStd500CalculationDeletions(target, deletes, () => true, {coversBaseline: false}),
    ).rejects.toThrow('FUNCTION_CHANGED')
    expect(request.mock.calls.map(([r]) => r.method)).toEqual([apiMethods.getDiagnosticRoutes])
})
