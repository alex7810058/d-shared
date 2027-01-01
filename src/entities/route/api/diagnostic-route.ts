import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

/** Указывает, что сервер вернул пустой список диагностических маршрутов агрегата. */
export class DiagnosisRouteMissingError extends Error {}

/** Возвращает сохранённый маршрут агрегата или первый доступный маршрут. */
export async function resolveDiagnosisRoute(uid: number, selected: number | null): Promise<number> {
    const routes = await diezApi.request(
        {iface: apiIfaces.diaes, method: apiMethods.getDiagnosticRoutes, data: {uid}},
        (data) => {
            if (!Array.isArray(data))
                throw new Error('Некорректный список диагностических маршрутов')
            return data.map((item: unknown) => {
                if (!item || typeof item !== 'object')
                    throw new Error('Некорректный диагностический маршрут')
                const row = item as Record<string, unknown>
                if (row.uid !== uid || !Number.isSafeInteger(row.id) || Number(row.id) <= 0)
                    throw new Error('Некорректный диагностический маршрут')
                return Number(row.id)
            })
        },
    )
    const routeId = selected !== null && routes.includes(selected) ? selected : routes[0]
    if (!routeId)
        throw new DiagnosisRouteMissingError('Для агрегата не настроен диагностический маршрут')
    return routeId
}
