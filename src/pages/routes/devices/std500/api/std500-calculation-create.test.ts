import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {createStd500Calculation} from './std500-calculation-create'

const receipt = {uid: 12, measureRouteId: 8, diagnosticRouteId: 19, created: true}
const route = {
    id: 19,
    uid: 12,
    name: 'Расчёт',
    std500CalculationStandard: true,
    measureRouteId: 8,
    routeContractVersion: 5,
    items: [701, 702].map((id) => ({
        id,
        sourceMeasureItemId: null,
        diagnosisConfig: {
            standard: {
                inputKind: 'Spectrum',
                deviceType: 'AudioCard',
                direction: 'Vert',
                fulcrumNo: 1,
            },
        },
    })),
}

afterEach(() => vi.restoreAllMocks())

test('перечитывает расчётные функции с независимыми ID после создания стандарта', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (command, parse) =>
            parse(
                command.method === apiMethods.createStd500StandardCalculationRoute
                    ? receipt
                    : [route],
            ),
        )
    const result = await createStd500Calculation(12, 8)
    expect(result.route.items.map(({id}) => id)).toEqual([701, 702])
    expect(request.mock.calls.map(([command]) => command)).toMatchObject([
        {
            method: apiMethods.createStd500StandardCalculationRoute,
            data: {uid: 12, measureRouteId: 8},
        },
        {
            method: apiMethods.getDiagnosticRoutes,
            data: {uid: 12, ids: [19], routeContractVersion: 5},
        },
    ])
})

test('проверяет повторным чтением заполнение выбранного пустого маршрута', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (command, parse) =>
            parse(
                command.method === apiMethods.createStd500StandardCalculationRoute
                    ? receipt
                    : [{...route, items: []}],
            ),
        )
    await expect(createStd500Calculation(12, 8, 19)).rejects.toThrow('состав')
    expect(request.mock.calls[0]?.[0].data).toEqual({
        uid: 12,
        measureRouteId: 8,
        diagnosticRouteId: 19,
    })
})
