import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

/** Загружает страницу дат-кандидатов для агрегата и диагностического маршрута. */
export function getMeasurementDates(
    uid: number,
    diagnosticRouteId: number,
    limit: number,
    before?: string,
) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosisAvailableDates,
            data: {uid, diagnosticRouteId, limit, ...(before ? {before} : {})},
        },
        (data) => {
            const page = data as Record<string, unknown> | null
            if (
                page?.uid !== uid ||
                page.diagnosticRouteId !== diagnosticRouteId ||
                !Array.isArray(page.dates) ||
                typeof page.hasMore !== 'boolean'
            )
                throw new Error('Некорректный список дат измерений')
            const dates = page.dates.map((row: {date?: unknown} | null) => {
                const date = row?.date
                if (
                    typeof date !== 'string' ||
                    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(date) ||
                    !Number.isFinite(Date.parse(date))
                )
                    throw new Error('Некорректное время измерения')
                return date
            })
            const latestCandidateDate = dates[0] ?? null
            const last = dates.at(-1)
            if (
                page.latestCandidateDate !== latestCandidateDate ||
                (page.hasMore && !last) ||
                (before && latestCandidateDate && latestCandidateDate >= before) ||
                dates.some((date, index) => {
                    const previous = dates[index - 1]
                    return previous !== undefined && date >= previous
                })
            )
                throw new Error('Некорректная страница дат измерений')
            return {dates, latestCandidateDate, nextBefore: page.hasMore ? last : undefined}
        },
    )
}
