import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {
    emptyRouteDeviceRepository,
    EmptyRouteDeviceUncertainError,
} from '../empty-route-device-repository'
import {parseRoutes} from '../parsers'

const raw = {
    id: 8,
    uid: 12,
    name: 'Пустой',
    routeTypeId: 17,
    routeContractVersion: 5,
    targetDeviceTypeCode: 18,
    deviceSnapshot: null,
    deviceExtension: {kind: 'STD3300', contractVersion: 1, config: {usedChannels: 1}},
    items: [],
}
const base = () => parseRoutes([raw], 12)[0]!
afterEach(() => vi.restoreAllMocks())

test('меняет прибор положительного ID и сохраняет расширение после повторного чтения', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([raw]))
    const plan = await emptyRouteDeviceRepository.prepare(base(), 22)
    request.mockImplementationOnce(async (_request, parse) => parse([raw]))
    request.mockImplementationOnce(async (_request, parse) => parse({persistedMeasureRouteId: 8}))
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...raw, targetDeviceTypeCode: 22}]),
    )
    expect((await emptyRouteDeviceRepository.apply(plan)).raw.deviceExtension).toEqual(
        raw.deviceExtension,
    )
    expect(request.mock.calls[2]![0]).toMatchObject({
        method: apiMethods.saveEmptyMeasureRouteHeader,
        data: {
            uid: 12,
            measureRoute: {
                id: 8,
                uid: 12,
                name: 'Пустой',
                routeTypeId: 17,
                targetDeviceTypeCode: 22,
                items: [],
            },
        },
    })
})

test('не перезаписывает маршрут после появления функций между подготовкой и записью', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([raw]))
    const plan = await emptyRouteDeviceRepository.prepare(base(), 16)
    request.mockImplementationOnce(async (_request, parse) => parse([{...raw, name: 'Изменён'}]))
    await expect(emptyRouteDeviceRepository.apply(plan)).rejects.toThrow(
        'Сохранённая версия маршрута изменилась',
    )
    expect(
        request.mock.calls.filter(([row]) => row.method === apiMethods.saveEmptyMeasureRouteHeader),
    ).toHaveLength(0)
})

test('при таймауте проверяет сохранение чтением без повторной записи', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([raw]))
    const plan = await emptyRouteDeviceRepository.prepare(base(), 21)
    request.mockImplementationOnce(async (_request, parse) => parse([raw]))
    request.mockRejectedValueOnce(new Error('TIMEOUT'))
    request.mockImplementationOnce(async (_request, parse) => parse([raw]))
    await expect(emptyRouteDeviceRepository.apply(plan)).rejects.toBeInstanceOf(
        EmptyRouteDeviceUncertainError,
    )
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...raw, targetDeviceTypeCode: 21}]),
    )
    expect((await emptyRouteDeviceRepository.reconcile(plan)).id).toBe(8)
    expect(
        request.mock.calls.filter(([row]) => row.method === apiMethods.saveEmptyMeasureRouteHeader),
    ).toHaveLength(1)
})

test('передаёт проверку рабочего контекста при отправке G1', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([raw]))
    const plan = await emptyRouteDeviceRepository.prepare(base(), 21)
    request.mockImplementationOnce(async (_request, parse) => parse([raw]))
    request.mockImplementationOnce(async (_request, parse) => parse({persistedMeasureRouteId: 8}))
    request.mockImplementationOnce(async (_request, parse) =>
        parse([{...raw, targetDeviceTypeCode: 21}]),
    )
    const current = vi.fn<() => boolean>().mockReturnValue(true)
    await emptyRouteDeviceRepository.apply(plan, current)
    expect(request.mock.calls[2]![2]).toEqual({isCurrent: current})
})
