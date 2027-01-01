import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

const statusSchema = z.object({
    deviceType: z.literal('STD510'),
    deviceModelId: z.literal(22),
    deviceModel: z.literal('STD-510'),
    connectionStatus: z.string(),
    usbConnected: z.boolean(),
    usbExchangeReady: z.boolean(),
    modelVerifiedByOpcode0: z.boolean(),
    usbDevicePath: z.string().nullable(),
    exchangeAddress: z.string().nullable(),
    hubUid: z.string().nullable(),
    failureCode: z.string().nullable(),
    deviceWritePerformed: z.literal(false),
    databaseWritePerformed: z.literal(false),
    automaticUnpackSupported: z.boolean().optional(),
})

/** Читает состояние через Runtime Hub; не запускает запись маршрута. */
export async function discoverStd510(hubUid?: string) {
    const data = hubUid === undefined ? {} : {hubUid: z.string().trim().min(1).parse(hubUid)}
    return diezApi.request(
        {iface: apiIfaces.hub, method: apiMethods.std510ModelUsbDiscoveryRequest, data},
        (value) => {
            const status = parseSchema(statusSchema, value)
            return {
                ...status,
                ready:
                    status.connectionStatus === 'CONNECTED' &&
                    status.usbConnected &&
                    status.usbExchangeReady &&
                    status.modelVerifiedByOpcode0,
            }
        },
    )
}
