import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const schema = z.object({
    strength: z.number(),
    parameters: z.array(
        z.object({
            name: z.string().min(1),
            pointNo: z.number().int().positive(),
            targetNo: z.number().int().nonnegative(),
            blockName: z.string().min(1),
            limit: z.number(),
        }),
    ),
})

/** Получает уставки текущего плана и предельную силу дефекта из профиля Hub. */
export function getTrendLimits(uid: number, diagnosticRouteId?: number) {
    return diezApi.request(
        {iface: apiIfaces.diaes, method: apiMethods.getTrendLimits, data: {uid, diagnosticRouteId}},
        (data) => {
            const {strength, parameters} = schema.parse(data)
            const values = new Map<string, number>()
            for (const {name, pointNo, targetNo, blockName, limit} of parameters) {
                const key = JSON.stringify([name, pointNo, targetNo, blockName])
                if (values.has(key)) throw new Error('Неоднозначная уставка параметра')
                values.set(key, limit)
            }
            return {strength, values}
        },
    )
}
