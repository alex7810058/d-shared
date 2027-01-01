import {z} from 'zod'

import {readDiagnosisPages} from '@/entities/diagnosis'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

// Страница включает архивные параметры или дефекты каждого запуска.
const pageSize = 8
const rowSchema = z.object({
    uid: z.number().int().positive(),
    id: z.number().int().positive(),
    diagnosticRouteId: z.number().int().positive().nullish(),
    active: z.boolean().optional(),
    isForecast: z.boolean().optional(),
    date: z.string().refine((value) => Number.isFinite(Date.parse(value))),
    legacyDParams: z.array(z.unknown()).nullable(),
    trendParameters: z.array(z.unknown()).optional(),
})

/** Проверяет историю выбранного агрегата и сохраняет архивные параметры. */
export function parseTrendHistory(data: unknown, uid: number) {
    const rows = z.array(rowSchema).parse(data)
    if (rows.some((row) => row.uid !== uid)) throw new Error('История другого агрегата')
    return rows
}

/** Загружает параметры активных диагнозов за выбранный интервал. */
export async function getTrendHistory(
    uid: number,
    from: string,
    till: string,
    signal?: AbortSignal,
) {
    const rows = await readDiagnosisPages(pageSize, (cursor, limit) => {
        signal?.throwIfAborted()
        return diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.getDiagnosisHistory,
                data: {
                    uid,
                    from,
                    till,
                    ...cursor,
                    limit,
                    activeOnly: true,
                    latestFirst: false,
                    includeStates: false,
                    includeDParams: true,
                },
            },
            (data) => parseTrendHistory(data, uid),
        )
    })
    return rows.filter((row) => row.active !== false && !row.isForecast)
}

/** Загружает компактные архивные состояния без полного диагностического отчёта. */
export async function getTrendDefects(
    uid: number,
    from: string,
    till: string,
    signal?: AbortSignal,
) {
    const rows = await readDiagnosisPages(pageSize, (cursor, limit) => {
        signal?.throwIfAborted()
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.queryDiagnosticRuns,
                data: {
                    uid,
                    from,
                    till,
                    ...cursor,
                    limit,
                    activeOnly: true,
                    latestFirst: false,
                    prognosisHistoryOnly: true,
                    includeBlockDisplayNames: true,
                },
            },
            (data) => {
                const rows = z
                    .array(
                        z.object({
                            uid: z.number(),
                            id: z.coerce.number().int().positive(),
                            active: z.boolean().optional(),
                            isForecast: z.boolean().optional(),
                            ts: z.string(),
                            legacyDiagnosisArchiveStates: z.array(z.unknown()).nullable(),
                        }),
                    )
                    .parse(data)
                if (rows.some((row) => row.uid !== uid || !Number.isFinite(Date.parse(row.ts))))
                    throw new Error('Некорректная история состояний')
                return rows
            },
        )
    })
    return rows.filter((row) => row.active !== false && !row.isForecast)
}
