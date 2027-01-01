import {z} from 'zod'

import {parseDiagnosisHistory} from '@/entities/diagnosis'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {ArchivedDiagnosis} from '../model/archive'
import {completeArchive} from '../utils/utils'

const archiveRow = z.object({
    id: z.union([z.number().int().positive(), z.string().regex(/^[1-9]\d*$/)]),
    uid: z.number().int().positive(),
    ts: z.string(),
    resultPayload: z.record(z.string(), z.unknown()).nullish(),
    legacyStates: z.unknown().optional(),
    legacyDiagnosisArchiveStates: z.unknown().optional(),
    legacyDParams: z.unknown().optional(),
    summary: z.unknown().optional(),
})

/** Читает точную архивную запись вместе с сохранёнными строками старых диагнозов. */
export function getArchivedDiagnosis(uid: number, runId: number) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.queryDiagnosticRuns,
            data: {
                uid,
                runId,
                includeStates: false,
                includeCalculationTrace: false,
                includeDParams: true,
            },
        },
        (data): ArchivedDiagnosis => {
            const parsed = z.tuple([archiveRow]).safeParse(data)
            if (!parsed.success) throw new Error('Некорректный ответ архива диагнозов')
            const [row] = parsed.data
            if (row.uid !== uid || String(row.id) !== String(runId))
                throw new Error('Выбранный диагноз не найден')

            const payload = row.resultPayload
            const archiveStates =
                row.legacyDiagnosisArchiveStates ?? payload?.legacyDiagnosisArchiveStates
            const archiveParameters = row.legacyDParams ?? payload?.legacyDParams
            const legacyStates = payload?.legacyStates ?? row.legacyStates
            const resultPayload = {
                ...payload,
                legacyStates: Array.isArray(legacyStates) ? legacyStates : [],
                legacyDiagnosisArchiveStates: archiveStates,
                legacyDParams: archiveParameters,
                legacyFailurePrognosis:
                    payload?.legacyFailurePrognosis ?? payload?.LegacyFailurePrognosis,
                summary: payload?.summary ?? row.summary,
            }
            const result = parseDiagnosisHistory(
                [{uid, date: row.ts, technical: {resultPayload}}],
                uid,
            )
            if (!result) throw new Error('Выбранный диагноз не найден')

            return completeArchive(result, resultPayload, !payload || !Array.isArray(legacyStates))
        },
    )
}
