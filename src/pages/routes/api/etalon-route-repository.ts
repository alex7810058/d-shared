import {z} from 'zod'

import {etalonApi, type EtalonSummary} from '@/entities/etalon'
import {measurementConfigSchema} from '@/entities/route'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    RequestContextChangedError,
} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {MeasureRoute, RouteItem} from '../model/types'
import {RouteCopyVerificationMismatch} from '../utils/route-copy-verification'
import {fingerprint} from '../utils/utils'
import {routesRepository} from './routes-repository'
import {routeIdSchema} from './schemas'

const copiedItemSchema = z.object({
    tagAddr: z.string().nullable(),
    enabled: z.boolean(),
    sortOrder: z.int().nonnegative(),
    measurementConfig: measurementConfigSchema,
})
const resultSchema = z.object({
    contractVersion: z.literal(1),
    etalonId: routeIdSchema,
    revision: routeIdSchema,
    targetUid: routeIdSchema,
    targetRouteId: routeIdSchema,
    routeTypeId: routeIdSchema,
    sourceRouteId: routeIdSchema,
    sourceItemCount: z.int().positive(),
    targetItemCount: z.int().nonnegative(),
    outOfRangeFulcrums: z.array(routeIdSchema),
    previewSha256: z.string().regex(/^[a-f0-9]{64}$/i),
    expectedItems: z.array(copiedItemSchema).min(1),
})
const previewSchema = resultSchema.extend({
    readOnly: z.literal(true),
    databaseWritePerformed: z.literal(false),
})
const applySchema = resultSchema.extend({databaseWritePerformed: z.boolean()})

type EtalonResult = z.infer<typeof resultSchema>
export interface EtalonReplacementPlan {
    data: {
        etalonId: number
        expectedRevision: number
        targetUid: number
        targetRouteId: number
    }
    preview: EtalonResult
    base: MeasureRoute
}

const loadFailure = 'Не удалось загрузить маршрут из эталона.'
const stale = 'Эталон или текущий маршрут изменился. Обновите данные и повторите загрузку.'

export class EtalonRouteStaleError extends Error {
    constructor() {
        super(stale)
    }
}

export class EtalonRouteUncertainError extends Error {
    constructor() {
        super('Не удалось подтвердить замену маршрута. Проверьте сохранение.')
    }
}

function confirmedError(error: unknown) {
    if (error instanceof RequestContextChangedError) return error
    if (!(error instanceof ApiResponseError)) return null
    if (/ETALON_(?:ROUTE_STALE|REVISION_CONFLICT)/u.test(error.message))
        return new EtalonRouteStaleError()
    if (/ETALON_ROUTE_(?:EMPTY_SOURCE|SOURCE_NOT_CONFIGURED)/u.test(error.message))
        return new Error('В эталоне нет функций выбранного вида маршрута.')
    if (/ETALON_ROUTE_DEVICE_MISMATCH/u.test(error.message))
        return new Error('Маршрут эталона предназначен для другого прибора.')
    if (/ETALON_ROUTE_UNSUPPORTED_DATA/u.test(error.message))
        return new Error('Формат сохранённого маршрута пока не поддерживает замену из эталона.')
    if (/ETALON_ROUTE_OUT_OF_RANGE/u.test(error.message))
        return new Error('Подтвердите загрузку функций опор за пределами диапазона агрегата.')
    if (/неизвестный метод|метод.*не найден|unknown method|method.*not found/iu.test(error.message))
        return new Error('Загрузка маршрута из эталона пока недоступна на сервере.')
    return null
}

function orderedItems(
    items: ReadonlyArray<
        Pick<RouteItem, 'tagAddr' | 'enabled' | 'sortOrder'> & {measurementConfig: unknown}
    >,
) {
    return items
        .map(({tagAddr, enabled, sortOrder, measurementConfig}) =>
            fingerprint({tagAddr, enabled, sortOrder, measurementConfig}),
        )
        .sort()
}

async function currentRoute(base: MeasureRoute, current?: () => boolean) {
    const routes = await routesRepository.getRoutes(base.uid, current)
    return routes.find(({id}) => id === base.id)
}

async function verify(
    plan: EtalonReplacementPlan,
    current?: () => boolean,
    reportMismatch = false,
) {
    try {
        const saved = await currentRoute(plan.base, current)
        const expected = fingerprint(orderedItems(plan.preview.expectedItems))
        if (
            !saved ||
            saved.routeTypeId !== plan.base.routeTypeId ||
            saved.name !== plan.base.name ||
            saved.raw.targetDeviceTypeCode !== plan.base.raw.targetDeviceTypeCode ||
            fingerprint(orderedItems(saved.items)) !== expected
        )
            throw reportMismatch
                ? new RouteCopyVerificationMismatch(saved)
                : new EtalonRouteUncertainError()
        return saved
    } catch (error) {
        if (error instanceof RouteCopyVerificationMismatch) throw error
        throw new EtalonRouteUncertainError()
    }
}

/** Выбирает один вид маршрута из эталона, применяет план и сверяет запись чтением. */
export const etalonRouteRepository = {
    list: etalonApi.list,

    async preview(base: MeasureRoute, source: EtalonSummary, current: () => boolean) {
        const data = {
            etalonId: source.etalonId,
            expectedRevision: source.revision,
            targetUid: base.uid,
            targetRouteId: base.id,
        }
        try {
            const preview = await diezApi.request(
                {iface: apiIfaces.unit, method: apiMethods.previewEtalonMeasureRoute, data},
                (payload) => parseSchema(previewSchema, payload),
                {isCurrent: current},
            )
            if (
                preview.etalonId !== data.etalonId ||
                preview.revision !== data.expectedRevision ||
                preview.targetUid !== data.targetUid ||
                preview.targetRouteId !== data.targetRouteId ||
                preview.routeTypeId !== base.routeTypeId ||
                preview.targetItemCount !== base.items.length ||
                preview.sourceItemCount !== preview.expectedItems.length
            )
                throw new EtalonRouteStaleError()
            const latest = await currentRoute(base, current)
            if (!latest || fingerprint(latest) !== fingerprint(base))
                throw new EtalonRouteStaleError()
            return {data, preview, base} satisfies EtalonReplacementPlan
        } catch (error) {
            if (error instanceof EtalonRouteStaleError) throw error
            throw confirmedError(error) ?? new Error(loadFailure)
        }
    },

    async apply(
        plan: EtalonReplacementPlan,
        confirmOutOfRange: boolean,
        canWrite: () => boolean,
        canRead = canWrite,
    ) {
        if (!canWrite()) throw new RequestContextChangedError()
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.unit,
                    method: apiMethods.applyEtalonMeasureRoute,
                    data: {
                        ...plan.data,
                        expectedPreviewSha256: plan.preview.previewSha256,
                        ...(confirmOutOfRange ? {confirmOutOfRange: true} : {}),
                    },
                },
                (payload) => {
                    const {databaseWritePerformed: _stored, ...result} = parseSchema(
                        applySchema,
                        payload,
                    )
                    if (fingerprint(result) !== fingerprint(resultSchema.parse(plan.preview)))
                        throw new EtalonRouteUncertainError()
                },
                {isCurrent: canWrite},
            )
        } catch (error) {
            const rejected = confirmedError(error)
            if (rejected) throw rejected
        }
        return verify(plan, canRead)
    },

    verify,
}
