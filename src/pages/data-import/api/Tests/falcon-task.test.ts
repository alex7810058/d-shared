import {beforeEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, type diezApi} from '@/shared/api'

import {falconExchange} from '../falcon-exchange'

const request = vi.hoisted(() => vi.fn<typeof diezApi.request>())
vi.mock('@/shared/api', async (original) => ({
    ...(await original<typeof import('@/shared/api')>()),
    diezApi: {request},
}))

const target = {hubUid: 'hub-1', collectPath: '/media/Collect'}
const items = [
    {kind: 'contour' as const, unitUid: 2, mode: 31 as const, pointNo: 3},
    {kind: 'route' as const, unitUid: 1, measureRouteId: 42},
    {kind: 'contour' as const, unitUid: 1, mode: 32 as const, pointNo: 1},
]

beforeEach(() => {
    request.mockReset()
})

test('записывает состав разных агрегатов одним запросом в переданном порядке', async () => {
    request.mockImplementation(async (_command, parse) =>
        parse({deviceType: 'Falcon', ...target, status: 'WRITTEN', routeLocation: 'PS/B1/RT404'}),
    )
    const result = await falconExchange.writeTask(target, items, 'Обход', () => true)
    expect(result.routeLocation).toBe('PS/B1/RT404')
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        iface: apiIfaces.hub,
        method: apiMethods.falconModelRouteWriteRequest,
        data: {...target, items, settings: {routeName: 'Обход'}},
    })
})

test('отклоняет чужой каталог и неправильную точку основания', async () => {
    request.mockImplementation(async (_command, parse) =>
        parse({
            deviceType: 'Falcon',
            ...target,
            collectPath: '/other',
            status: 'WRITTEN',
            routeLocation: 'PS/B1/RT404',
        }),
    )
    await expect(falconExchange.writeTask(target, items, 'Обход', () => true)).rejects.toThrow(
        'Ответ Falcon относится к другому каталогу',
    )
    request.mockClear()
    await expect(
        falconExchange.writeTask(
            target,
            [{kind: 'contour', unitUid: 1, mode: 32, pointNo: 2}],
            'Обход',
            () => true,
        ),
    ).rejects.toThrow(/Invalid input/)
    expect(request).not.toHaveBeenCalled()
})
