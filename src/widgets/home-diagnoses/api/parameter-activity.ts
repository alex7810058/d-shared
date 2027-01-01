import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const parameter = z.object({
    fulcrumId: z.string().min(1),
    pointNo: z.int().positive(),
    processorName: z.string().min(1),
    referenceParameterId: z.int().positive(),
    targetNo: z.int().nonnegative(),
    enabled: z.boolean(),
    reason: z.string().optional(),
})
const highLimit = parameter
    .pick({fulcrumId: true, referenceParameterId: true, targetNo: true})
    .extend({highLimit: z.number().nullable()})
export type ParameterActivity = z.infer<typeof parameter> & {highLimit?: number | null}

function read(uid: number, value: unknown): ParameterActivity[] {
    const data = z
        .object({
            uid: z.literal(uid),
            parameters: z.array(parameter),
            highLimits: z.array(highLimit).optional(),
        })
        .parse(value)
    if (!data.highLimits?.length) return data.parameters
    return data.parameters.map((row) => ({
        ...row,
        highLimit: data.highLimits?.find(
            (item) =>
                item.fulcrumId === row.fulcrumId &&
                item.referenceParameterId === row.referenceParameterId &&
                item.targetNo === row.targetNo,
        )?.highLimit,
    }))
}

export const parameterActivityRepository = {
    get: (uid: number) =>
        diezApi.request(
            {iface: apiIfaces.unit, method: apiMethods.getDiagnosticParameterActivity, data: {uid}},
            (data) => read(uid, data),
        ),
    set: (uid: number, row: ParameterActivity) =>
        diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.setDiagnosticParameterActivity,
                data: {uid, ...parameter.parse(row)},
            },
            (data) => read(uid, data),
        ),
    saveHighLimit: (
        uid: number,
        {fulcrumId, referenceParameterId, targetNo, pointNo, processorName}: ParameterActivity,
        wholeUnit: boolean,
        highLimit: number | null,
    ) =>
        diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.setDiagnosticParameterHighLimit,
                data: {
                    uid,
                    fulcrumId,
                    referenceParameterId,
                    targetNo,
                    pointNo,
                    processorName,
                    wholeUnit,
                    highLimit,
                },
            },
            (data) => z.object({uid: z.literal(uid)}).parse(data),
        ),
}
