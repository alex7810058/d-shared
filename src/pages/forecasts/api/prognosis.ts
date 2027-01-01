import {z} from 'zod'

import {parseDiagnosisHistory} from '@/entities/diagnosis'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {createUuid} from '@/shared/lib/uuid'

import {completeArchive} from '../utils/utils'

const forecastState = z
    .union([
        z.literal(0),
        z.literal(1),
        z.literal(2),
        z.literal(3),
        z.enum(['None', 'Low', 'Medium', 'High']),
    ])
    .transform(
        (value) =>
            ({
                0: 'дефекты не выявлены',
                None: 'дефекты не выявлены',
                1: 'небольшие дефекты',
                Low: 'небольшие дефекты',
                2: 'предаварийное состояние',
                Medium: 'предаварийное состояние',
                3: 'аварийное состояние',
                High: 'аварийное состояние',
            })[value],
    )

const forecastGroup = z.object({
    group: z.string().trim().min(1),
    isSupported: z.boolean(),
    forecastState,
})

const forecast = z.object({
    state: forecastState,
    historyCount: z
        .union([z.number(), z.string().regex(/^\d+$/).transform(Number)])
        .pipe(z.int().positive())
        .optional()
        .catch(undefined),
    defectGroups: z
        .array(forecastGroup.nullable().catch(null))
        .catch([])
        .transform((groups) =>
            groups.flatMap((group) =>
                group?.isSupported ? [{name: group.group, state: group.forecastState}] : [],
            ),
        ),
})

const count = z
    .union([z.number(), z.string().regex(/^\d+$/).transform(Number)])
    .pipe(z.int().nonnegative())
const dateForecast = z.object({
    status: z.literal('Predicted'),
    diagnosisCount: count,
    historyFrom: z.iso.date().nullable(),
    forecastParameterCount: count,
    archiveNote: z.string().trim().nullish(),
})
const coverage = z.object({
    stateFullyDefinedCount: count,
    statePartiallyDefinedCount: count,
    stateNoDefinedLocatorsCount: count,
    stateWithoutLocatorsCount: count,
    isFullyDefined: z.boolean(),
})
const resultSchema = z.looseObject({
    legacyStateCoverage: coverage.nullish(),
    dateForecast: dateForecast.nullish(),
    prognosis: forecast.nullish(),
    legacyStates: z.array(z.unknown()).nullish(),
    legacyDiagnosisArchiveStates: z.array(z.unknown()).nullish(),
    configurationSnapshot: z.unknown().optional(),
})
const prognosisResponse = z.discriminatedUnion('status', [
    z.object({
        uid: count.optional(),
        diagnosticRouteId: count.optional(),
        runId: z.int().positive().nullish(),
        databaseWritePerformed: z.boolean().optional(),
        status: z.literal('Predicted'),
        isSupported: z.literal(true),
        forecastDate: z.iso.datetime({offset: true}),
        result: resultSchema.optional(),
    }),
    z.object({
        status: z.literal('Unavailable'),
        uid: count.optional(),
        diagnosticRouteId: count.optional(),
        databaseWritePerformed: z.literal(false).optional(),
        runId: z.null().optional(),
        isSupported: z.literal(false),
        forecastDate: z.null(),
        comment: z.string().nullish(),
        result: z.object({dateForecast: z.object({status: z.string()}).nullish()}).nullish(),
    }),
])

/** Запрашивает прогноз состояния маршрута на точную дату и время. */
export async function prognoseForDate(
    uid: number,
    diagnosticRouteId: number,
    prognosisDate: string,
    progressId = createUuid(),
    isCurrent?: () => boolean,
) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.prognoseForDate,
            data: {uid, diagnosticRouteId, prognosisDate, progressId},
        },
        (data) => {
            const response = prognosisResponse.parse(data)
            if (
                (response.uid !== undefined && response.uid !== uid) ||
                (response.diagnosticRouteId !== undefined &&
                    response.diagnosticRouteId !== diagnosticRouteId)
            )
                throw new Error('Расчёт получен для другого агрегата или маршрута')
            if (response.status === 'Unavailable') return response
            if (Date.parse(response.forecastDate) !== Date.parse(prognosisDate))
                throw new Error('Прогноз получен на другую дату')
            const raw = response.result
            const details = raw?.dateForecast
            if (!details) {
                if (!raw?.prognosis) throw new Error('Нет результата прогноза')
                return {...response, result: {prognosis: raw.prognosis, dateForecast: undefined}}
            }
            if (
                response.uid !== uid ||
                response.diagnosticRouteId !== diagnosticRouteId ||
                !response.runId ||
                !response.databaseWritePerformed
            )
                throw new Error('Сохранение прогноза на выбранную дату не подтверждено')
            const resultPayload = {
                ...raw,
                legacyStates: raw.legacyStates ?? [],
                legacyDiagnosisArchiveStates: raw.legacyDiagnosisArchiveStates,
                legacyFailurePrognosis: null,
            }
            const diagnosis = parseDiagnosisHistory(
                [{uid, date: response.forecastDate, isForecast: true, technical: {resultPayload}}],
                uid,
                'forecast',
            )
            if (!diagnosis) throw new Error('Нет прогнозного диагноза')
            const {blocks} = completeArchive(diagnosis, resultPayload, false)
            return {
                ...response,
                result: {
                    prognosis: undefined,
                    dateForecast: {...details, blocks, coverage: raw.legacyStateCoverage},
                },
            }
        },
        {timeoutMs: config.diezApi.prognosisTimeoutMs, isCurrent},
    )
}
