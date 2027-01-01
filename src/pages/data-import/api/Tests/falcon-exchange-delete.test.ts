import {beforeEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, type diezApi} from '@/shared/api'

import {falconExchange} from '../falcon-exchange'

const request = vi.hoisted(() => vi.fn<typeof diezApi.request>())
vi.mock('@/shared/api', async (original) => ({
    ...(await original<typeof import('@/shared/api')>()),
    diezApi: {request},
}))
const target = {hubUid: 'hub-1', collectPath: '/media/Collect'}
const location = 'PS/B1/RT404'
const report = {
    deviceType: 'Falcon',
    ...target,
    status: 'DELETED',
    routeLocation: location,
    xmlFileName: 'RT404.xml',
    routeName: 'Маршрут',
}
beforeEach(() => {
    request.mockReset()
})

test('удаляет выбранный маршрут из заданного каталога и проверяет ответ', async () => {
    request.mockImplementation(async (_command, parse) => parse(report))
    const current = () => true
    expect(await falconExchange.deleteRoute(target, location, current)).toMatchObject({
        deviceType: 'Falcon',
        ...target,
        status: 'DELETED',
        routeLocation: location,
    })
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        iface: apiIfaces.hub,
        method: apiMethods.falconModelRouteDeleteRequest,
        data: {...target, routeLocation: location},
    })
    expect(request.mock.calls[0]?.[2]).toMatchObject({isCurrent: current})
})
test.each([
    {change: {status: 'OK'}, message: /DELETED/},
    {change: {hubUid: 'other'}, message: 'Ответ Falcon относится к другому каталогу'},
    {change: {collectPath: '/other/Collect'}, message: 'Ответ Falcon относится к другому каталогу'},
    {change: {routeLocation: 'PS/B1/RT405'}, message: 'Удалён другой маршрут'},
    {change: {deviceType: 'STD500'}, message: /Falcon/},
])(
    'отклоняет ответ другого назначения или без подтверждения: $change',
    async ({change, message}) => {
        request.mockImplementation(async (_command, parse) => parse({...report, ...change}))
        await expect(falconExchange.deleteRoute(target, location, () => true)).rejects.toThrow(
            message,
        )
    },
)
test.each(['../outside', '/absolute', 'PS//RT404', 'PS/B1/../RT404', 'C:\\outside'])(
    'не отправляет небезопасный путь %s',
    async (path) => {
        await expect(falconExchange.deleteRoute(target, path, () => true)).rejects.toThrow(
            'Некорректный путь маршрута Falcon',
        )
        expect(request).not.toHaveBeenCalled()
    },
)
