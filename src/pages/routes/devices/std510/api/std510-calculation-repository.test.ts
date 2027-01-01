import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import type {CalculationItem} from '../model/std510-calculation'
import {
    CalculationSaveUnconfirmed,
    saveStd510CalculationRoute,
} from './std510-calculation-repository'

const item = (id: number, comment: string): CalculationItem => ({
    id,
    diagnosisConfig: {
        standard: {
            mode: 'Ordinary',
            size: 8192,
            input: 'PlugAndPlay',
            units: 'Accel',
            direction: 'Vert',
            fulcrumNo: 1,
            inputKind: 'Signal' as const,
            upperFreq: 1000,
            deviceType: 'STD510',
            filterFreq: 0,
            avgCount: 1,
            comment,
        },
    },
})
const draft = {
    id: 19,
    uid: 12,
    measureRouteId: 8,
    name: 'Расчёт',
    items: [item(91, 'Первый'), item(92, 'Второй')],
}
const base = {...draft, name: 'Исходный расчёт'}
const saved = {...draft, routeContractVersion: 5, measureRoute: {routeTypeId: 17}}
const previous = {...saved, name: base.name}
const measurement = {
    id: 8,
    uid: 12,
    name: 'Измерения',
    routeTypeId: 17,
    routeContractVersion: 5,
    items: draft.items.map(({id, diagnosisConfig}, index) => ({
        id,
        enabled: true,
        sortOrder: index,
        measurementConfig: {
            standard: {
                ...diagnosisConfig.standard!,
                unitChannelNo: null,
                frequencyBand: null,
                warnLimit: null,
                alarmLimit: null,
            },
        },
    })),
}

afterEach(() => vi.restoreAllMocks())

test('сохраняет весь состав по измерительным ID и возвращает результат серверного чтения', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getMeasureRoutes) return parse([measurement])
        return parse(
            request.method === apiMethods.getDiagnosticRoutes
                ? (request.data as {ids?: number[]}).ids
                    ? [saved]
                    : [previous]
                : {
                      success: true,
                      uid: 12,
                      routeContractVersion: 5,
                      diagnosticRouteId: 19,
                      measureRouteId: 8,
                      diagnosticRoutesSaved: 1,
                      diagnosticRouteItemsSaved: 2,
                      diagnosisConfigItemsSaved: 2,
                      measureRoutesSaved: 0,
                      measureRouteItemsSaved: 0,
                      measureRouteItemsDeleted: 0,
                  },
        )
    })

    const result = await saveStd510CalculationRoute(draft, base, () => true)

    expect(request.mock.calls.map(([request]) => request)).toEqual([
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosticRoutes,
            data: {uid: 12, routeContractVersion: 5},
        },
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getMeasureRoutes,
            data: {uid: 12, routeContractVersion: 5},
        },
        {
            iface: apiIfaces.diaes,
            method: apiMethods.putDiagnosticRouteBundle,
            data: {
                uid: 12,
                routeContractVersion: 5,
                diagnosticRoute: draft,
                expectedDiagnosticItems: base.items,
                expectedDiagnosticRouteName: base.name,
            },
        },
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosticRoutes,
            data: {uid: 12, routeContractVersion: 5, ids: [19]},
        },
    ])
    expect(result.id).toBe(19)
    expect(result.items.map((item) => item.raw.diagnosisConfig)).toEqual(
        draft.items.map((item) => item.diagnosisConfig),
    )
})

test.each(['', 'Расчёт  '])(
    'сохраняет историческое имя %j при работе со старым API',
    async (name) => {
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
            if (request.method === apiMethods.getDiagnosticRoutes)
                return parse([{...previous, name}])
            if (request.method === apiMethods.getCapabilities)
                return parse({
                    diagnosticRouteEditor: {
                        routeContractVersion: 5,
                        updateSupported: true,
                        measureRouteWritePerformed: false,
                        deviceIoSupported: false,
                    },
                })
            if (request.method === apiMethods.getMeasureRoutes) return parse([measurement])
            throw Error('Запись не ожидалась')
        })

        await expect(
            saveStd510CalculationRoute({...draft, name}, {...base, name}, () => true),
        ).rejects.toThrow('Для сохранения расчёта с этим названием нужно обновить API.')
        expect(request.mock.calls.map(([request]) => request.method)).toEqual([
            apiMethods.getDiagnosticRoutes,
            apiMethods.getCapabilities,
        ])
    },
)

test('подтверждает запись пустого состава для прежнего маршрута и того же источника', async () => {
    const cleared = {...draft, items: []}
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getMeasureRoutes) return parse([measurement])
        if (request.method === apiMethods.getDiagnosticRoutes)
            return parse(
                (request.data as {ids?: number[]}).ids ? [{...saved, items: []}] : [previous],
            )
        return parse({
            success: true,
            uid: 12,
            routeContractVersion: 5,
            diagnosticRouteId: 19,
            measureRouteId: 8,
            diagnosticRoutesSaved: 1,
            diagnosticRouteItemsSaved: 0,
            diagnosisConfigItemsSaved: 0,
            measureRoutesSaved: 0,
            measureRouteItemsSaved: 0,
            measureRouteItemsDeleted: 0,
        })
    })

    const result = await saveStd510CalculationRoute(cleared, base, () => true)

    expect(result).toMatchObject({id: 19, items: [], raw: {measureRouteId: 8}})
    expect(request.mock.calls[2]?.[0].data).toEqual({
        uid: 12,
        routeContractVersion: 5,
        diagnosticRoute: cleared,
        expectedDiagnosticItems: base.items,
        expectedDiagnosticRouteName: base.name,
    })
})

test('после потери чтения подтверждает частичное удаление без второй записи', async () => {
    const reduced = {...draft, items: draft.items.slice(0, 1)}
    let written = false
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getMeasureRoutes) return parse([measurement])
        if (request.method === apiMethods.getDiagnosticRoutes) {
            if ((request.data as {ids?: number[]}).ids) throw Error('Тайм-аут')
            return parse(written ? [{...saved, items: reduced.items}] : [previous])
        }
        written = true
        throw Error('Ответ потерян')
    })
    await expect(saveStd510CalculationRoute(reduced, base, () => true)).rejects.toBeInstanceOf(
        CalculationSaveUnconfirmed,
    )
    const result = await saveStd510CalculationRoute(reduced, base, () => true, true)
    expect(result.items.map(({id}) => id)).toEqual([91])
    const writes = request.mock.calls.filter(
        ([call]) => call.method === apiMethods.putDiagnosticRouteBundle,
    )
    expect(writes.map(([call]) => call.data)).toEqual([
        {
            uid: 12,
            routeContractVersion: 5,
            diagnosticRoute: reduced,
            expectedDiagnosticItems: base.items,
            expectedDiagnosticRouteName: base.name,
        },
    ])
})

test.each(['ITEMS', 'NAME'])(
    'при конфликте %s перед очисткой просит заново открыть маршрут',
    async (part) => {
        vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
            if (request.method === apiMethods.getMeasureRoutes) return parse([measurement])
            if (request.method === apiMethods.getDiagnosticRoutes) return parse([previous])
            throw new ApiResponseError(`route contract v5: EMPTY_ROUTE_UPDATE_${part}_CHANGED`)
        })

        await expect(
            saveStd510CalculationRoute({...draft, items: []}, base, () => true),
        ).rejects.toThrow('Сохранённая версия маршрута изменилась. Откройте его заново.')
    },
)

test('сверяет достаточность свежего измерительного сигнала до записи', async () => {
    const current = structuredClone(measurement)
    current.items[0]!.measurementConfig.standard.upperFreq = 500
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getMeasureRoutes) return parse([current])
        if (request.method === apiMethods.getDiagnosticRoutes) return parse([previous])
        throw new Error('Запись не ожидалась')
    })

    await expect(saveStd510CalculationRoute(draft, base, () => true)).rejects.toThrow(
        /длительность/,
    )
    expect(request.mock.calls.map(([request]) => request.method)).toEqual([
        apiMethods.getDiagnosticRoutes,
        apiMethods.getMeasureRoutes,
    ])
})

test('сверяет результат с JSON, который опускает незаданные поля', async () => {
    const cleared = structuredClone(draft)
    cleared.items[0]!.diagnosisConfig.standard!.avgCount = undefined
    const reread = structuredClone(saved)
    delete reread.items[0]!.diagnosisConfig.standard!.avgCount
    let written = false
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getMeasureRoutes) return parse([measurement])
        if (request.method === apiMethods.getDiagnosticRoutes)
            return parse(written ? [reread] : [previous])
        written = true
        throw new Error('Тайм-аут')
    })

    expect((await saveStd510CalculationRoute(cleared, base, () => true)).id).toBe(19)
})

test('не отправляет запись, если функция уже принадлежит другому расчётному маршруту', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_request, parse) => parse([previous, {...saved, id: 20}]))

    await expect(saveStd510CalculationRoute(draft, base, () => true)).rejects.toThrow(
        'уже используется',
    )
    expect(request).toHaveBeenCalledTimes(1)
})

test('оставляет результат неопределённым, когда после тайм-аута чтение не подтверждает запись', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getMeasureRoutes) return parse([measurement])
        if (request.method === apiMethods.getDiagnosticRoutes) return parse([previous])
        throw new Error('Тайм-аут')
    })

    await expect(saveStd510CalculationRoute(draft, base, () => true)).rejects.toBeInstanceOf(
        CalculationSaveUnconfirmed,
    )
    expect(
        request.mock.calls.filter(
            ([request]) => request.method === apiMethods.putDiagnosticRouteBundle,
        ),
    ).toHaveLength(1)
})

test('после тайм-аута сверяет результат и распознаёт сохранение без повтора записи', async () => {
    let written = false
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getMeasureRoutes) return parse([measurement])
        if (request.method === apiMethods.getDiagnosticRoutes)
            return parse(written ? [saved] : [previous])
        written = true
        throw new Error('Тайм-аут')
    })

    expect((await saveStd510CalculationRoute(draft, base, () => true)).id).toBe(19)
    expect(request.mock.calls.map(([request]) => request.method)).toEqual([
        apiMethods.getDiagnosticRoutes,
        apiMethods.getMeasureRoutes,
        apiMethods.putDiagnosticRouteBundle,
        apiMethods.getDiagnosticRoutes,
    ])
})
