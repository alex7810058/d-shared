import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

function lowerCaseKeys(value: unknown) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
    return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key.toLowerCase(), entry]),
    )
}

const report = z.preprocess(
    lowerCaseKeys,
    z
        .object({
            issuccess: z.boolean(),
            devicetype: z.literal('STD3300'),
            devicemodelid: z.union([z.literal(18), z.literal('18')]),
            devicekey: z.string().trim(),
            devicewritecommandssent: z.literal(false),
            devicereport: z.preprocess(lowerCaseKeys, z.object({connectionstatus: z.string()})),
        })
        .transform(({issuccess, devicekey, devicereport}) => ({
            isSuccess: issuccess,
            deviceKey: devicekey,
            connectionStatus: devicereport.connectionstatus,
        }))
        .refine(({isSuccess, deviceKey, connectionStatus}) =>
            isSuccess
                ? deviceKey.length > 0 && connectionStatus === 'READY'
                : deviceKey.length === 0 && connectionStatus !== 'READY',
        ),
)

export async function discoverStd3300() {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.portableDeviceDiscoveryRequest,
            data: {deviceType: 'STD3300'},
        },
        (data) => parseSchema(report, data),
    )
}
