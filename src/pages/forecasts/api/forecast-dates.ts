import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'

const options = {timeoutMs: config.diezApi.prognosisTimeoutMs}
const parameter = z.object({
    rowKind: z.literal('Physical'),
    name: z.string().min(1),
    originalName: z.string().min(1).optional(),
    pointNo: z.int().positive(),
    originalPointNo: z.int().positive().nullable().optional(),
    targetNo: z.int().nonnegative(),
    blockName: z.string().nullable(),
    procScheme: z.int(),
    value: z.number(),
    hiLimit: z.number().nullable(),
    unit: z.string().trim().nullish(),
})
export type ForecastParameter = z.infer<typeof parameter>
const history = z
    .array(
        z.object({
            id: z.int(),
            uid: z.int(),
            diagnosticRouteId: z.int(),
            active: z.literal(true),
            isForecast: z.literal(false).optional(),
            legacyDParams: z.array(z.unknown()).nullable(),
        }),
    )
    .length(1)

/** Читает параметры конкретного активного диагноза, не подменяя его последним за ту же дату. */
export async function getForecastParameters(uid: number, diagnosticRouteId: number, runId: number) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosisHistory,
            data: {
                uid,
                diagnosticRouteId,
                runId,
                activeOnly: true,
                includeDParams: true,
                includeStates: false,
                includeForecastParameters: true,
                limit: 1,
            },
        },
        (raw) => {
            const row = history.parse(raw)[0]
            if (
                !row ||
                row.uid !== uid ||
                row.diagnosticRouteId !== diagnosticRouteId ||
                row.id !== runId
            )
                throw new Error('Изменился исходный диагноз')
            return (row.legacyDParams ?? []).flatMap((value) => {
                const item = parameter.safeParse(value)
                if (
                    !item.success ||
                    item.data.originalPointNo === null ||
                    item.data.value < 0 ||
                    [7, 8].includes(item.data.procScheme)
                )
                    return []
                return [item.data]
            })
        },
    )
}
const instant = z.iso.datetime({offset: true})
const result = z
    .object({
        status: z.enum(['Predicted', 'Unavailable', 'NotValid']),
        date: instant.nullable(),
        model: z.string().optional(),
        comment: z.string(),
    })
    .refine((row) => row.status !== 'Predicted' || row.date !== null)

/** Ищет дату достижения заданного значения у конкретного параметра выбранной опоры. */
export function prognoseForValue(
    uid: number,
    diagnosticRouteId: number,
    runId: number,
    item: ForecastParameter,
    targetValue: number,
) {
    const {name, pointNo, targetNo, blockName} = item
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.prognoseForValue,
            data: {
                uid,
                diagnosticRouteId,
                runId,
                name,
                pointNo,
                targetNo,
                blockName,
                targetValue,
                utcOffsetMinutes: -new Date().getTimezoneOffset(),
            },
        },
        (raw) => result.parse(raw),
        options,
    )
}
const failures = z.object({
    status: z.enum(['InsufficientHistory', 'AlreadyFailed', 'Inside', 'Predicted', 'NoData']),
    diagnosisCount: z
        .union([z.number(), z.string().regex(/^\d+$/).transform(Number)])
        .pipe(z.int().nonnegative()),
    historyFrom: z.iso.date().nullable(),
    candidates: z
        .array(
            z.object({
                name: z.string(),
                date: instant,
                limit: z.number(),
                sourceKind: z.enum(['DS', 'DP']),
            }),
        )
        .max(3),
    comment: z.string(),
})

/** Запрашивает ближайшие даты отказа по активной истории выбранного маршрута. */
export function prognoseFailureDate(uid: number, diagnosticRouteId: number) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.prognoseFailureDate,
            data: {uid, diagnosticRouteId, utcOffsetMinutes: -new Date().getTimezoneOffset()},
        },
        (raw) => failures.parse(raw),
        options,
    )
}
