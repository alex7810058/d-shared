import {expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, type diezApi} from '@/shared/api'

import {discoverStd510} from '../std510-hub-discovery'

const request = vi.hoisted(() => vi.fn<typeof diezApi.request>())
vi.mock('@/shared/api', async (original) => ({
    ...(await original<typeof import('@/shared/api')>()),
    diezApi: {request},
}))

test('запрашивает обнаружение через Hub и проверяет готовность прибора', async () => {
    request.mockImplementation(async (_command, parse) =>
        parse({
            deviceType: 'STD510',
            deviceModelId: 22,
            deviceModel: 'STD-510',
            connectionStatus: 'CONNECTED',
            usbConnected: true,
            usbExchangeReady: true,
            modelVerifiedByOpcode0: true,
            usbDevicePath: null,
            exchangeAddress: null,
            hubUid: null,
            failureCode: null,
            deviceWritePerformed: false,
            databaseWritePerformed: false,
        }),
    )
    expect((await discoverStd510()).ready).toBe(true)
    expect(request.mock.calls.at(-1)?.[0]).toEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std510ModelUsbDiscoveryRequest,
        data: {},
    })
})

test('не считает прибор готовым без проверки модели', async () => {
    request.mockImplementation(async (_command, parse) =>
        parse({
            deviceType: 'STD510',
            deviceModelId: 22,
            deviceModel: 'STD-510',
            connectionStatus: 'CONNECTED',
            usbConnected: true,
            usbExchangeReady: true,
            modelVerifiedByOpcode0: false,
            usbDevicePath: null,
            exchangeAddress: null,
            hubUid: null,
            failureCode: null,
            deviceWritePerformed: false,
            databaseWritePerformed: false,
        }),
    )
    expect((await discoverStd510()).ready).toBe(false)
})
