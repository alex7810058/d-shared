import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {MeasureRoute} from '../model/types'
import {fingerprint} from '../utils/utils'
import {parseRoutes} from './parsers'
import {routesRepository} from './routes-repository'

const sha = z.string().regex(/^[a-f\d]{64}$/i)
const preparedSchema = z.object({
    measureRoute: z.unknown(),
    sourceRouteSha256: sha,
    deviceWritePerformed: z.literal(false),
    identityReconciliation: z.object({
        previousIdentity: z.string().min(1),
        authoritativeIdentity: z.string().min(1),
        changedItems: z.int().positive(),
        deviceWritePerformed: z.literal(false),
        requiresDbSave: z.literal(true),
        loadedDeviceBindingWillBeMarkedStale: z.literal(true),
    }),
})

/** Подготавливает исправление без записи и проверяет, что сервер изменил только идентичность. */
export async function prepareIdentityRepair(source: MeasureRoute) {
    const current = (await routesRepository.getRoutes(source.uid)).find(
        (row) => row.id === source.id,
    )
    if (!current || fingerprint(current.raw) !== fingerprint(source.raw))
        throw new Error('Сохранённая версия маршрута изменилась. Загрузите его заново.')
    const result = await diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.std500RouteEditorMutationRequest,
            data: {measureRoute: current.raw, mutation: {action: 'reconcile-aggregate-identity'}},
        },
        (data) => parseSchema(preparedSchema, data, 'Некорректный ответ подготовки исправления'),
    )
    const repaired = parseRoutes([result.measureRoute], source.uid)[0]
    if (!repaired || repaired.id !== source.id || repaired.items.length !== source.items.length)
        throw new Error('Получен другой маршрут')
    const expected = structuredClone(current.raw)
    const items = parseSchema(
        z.array(
            z
                .object({
                    measurementConfig: z
                        .object({
                            standard: z.object({legacyAggregateIdentity: z.string()}).passthrough(),
                        })
                        .passthrough(),
                })
                .passthrough(),
        ),
        expected.items,
    )
    let changed = 0
    for (const item of items) {
        const standard = item.measurementConfig.standard
        if (
            !standard ||
            standard.legacyAggregateIdentity !== result.identityReconciliation.previousIdentity
        )
            throw new Error('Маршрут содержит несовместимые идентификаторы')
        standard.legacyAggregateIdentity = result.identityReconciliation.authoritativeIdentity
        changed++
    }
    if (
        changed !== result.identityReconciliation.changedItems ||
        fingerprint({...expected, items}) !== fingerprint(repaired.raw)
    )
        throw new Error('Подготовленное исправление изменяет другие данные маршрута')
    return {route: repaired, sha: result.sourceRouteSha256, ...result.identityReconciliation}
}

/** Выполняет одну запись с защитой исходного состояния и проверяет результат повторным чтением. */
export async function saveIdentityRepair(
    prepared: Awaited<ReturnType<typeof prepareIdentityRepair>>,
) {
    const route = prepared.route
    const response = await diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.std500RouteSaveRequest,
            data: {
                uid: route.uid,
                measureRoute: route.raw,
                expectedSourceRouteSha256: prepared.sha,
            },
        },
        (data) =>
            parseSchema(
                z.object({
                    isSuccess: z.literal(true),
                    identityReconciled: z.literal(true),
                    measureRoutesSaved: z.literal(1),
                    measureRouteItemsSaved: z.literal(route.items.length),
                    measureRouteItemsDeleted: z.literal(0),
                    deviceWritePerformed: z.literal(false),
                    saveIsUpload: z.literal(false),
                }),
                data,
            ),
    )
    void response
    const saved = (await routesRepository.getRoutes(route.uid)).find((row) => row.id === route.id)
    if (!saved || fingerprint(saved.raw) !== fingerprint(route.raw))
        throw new Error('Не удалось подтвердить исправление')
    return saved
}
