import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {DiagnosisRun} from '../model/diagnosis'

const stateInputs = z.object({
    associations: z.array(z.object({locators: z.array(z.object({isDefined: z.boolean()}))})),
})

/** Убирает нулевые оценки без входных данных при расчёте и повторном открытии прогноза. */
export function forecastStateRow(row: unknown) {
    const parsed = stateInputs.safeParse(row)
    if (
        !parsed.success ||
        parsed.data.associations.some((a) => a.locators.some((l) => l.isDefined))
    )
        return row
    return {
        ...z.record(z.string(), z.unknown()).parse(row),
        probability: null,
        strength: null,
        strengthState: null,
    }
}

/** Запрашивает сохранённый прогноз по ID без отбора истории для нового расчёта. */
export function readForecastRun(uid: number, run: DiagnosisRun) {
    const {id: runId, diagnosticRouteId, date} = run
    const row = z.looseObject({
        uid: z.literal(uid),
        id: z.literal(runId),
        diagnosticRouteId:
            diagnosticRouteId === undefined ? z.int().positive() : z.literal(diagnosticRouteId),
        // Список хранит микросекунды, подробности возвращают миллисекунды.
        date: z.iso
            .datetime({offset: true})
            .refine((value) => Date.parse(value) === Date.parse(date)),
        isForecast: z.literal(true),
        legacyDParams: z.array(z.unknown()).nullish(),
        technical: z.looseObject({
            resultPayload: z.looseObject({legacyStates: z.array(z.unknown())}),
        }),
    })
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosisHistory,
            data: {
                uid,
                runId,
                diagnosticRouteId,
                includeTechnical: true,
                includeStates: false,
                includeDParams: true,
                limit: 1,
            },
        },
        (data) => z.tuple([row]).parse(data),
    )
}
