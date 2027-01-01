import {z} from 'zod'

import {measurementConfigSchema} from '@/entities/route'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    RequestContextChangedError,
} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {routesRepository} from '../../../api/routes-repository'
import {routeIdSchema} from '../../../api/schemas'
import type {MeasureRoute} from '../../../model/types'
import {RouteCopyVerificationMismatch} from '../../../utils/route-copy-verification'
import {fingerprint} from '../../../utils/utils'

const itemSchema = z.object({
    tagAddr: z.string().nullable(),
    enabled: z.boolean(),
    sortOrder: z.int().nonnegative(),
    measurementConfig: measurementConfigSchema,
})
const resultSchema = z.object({
    contractVersion: z.literal(1),
    sourceUid: routeIdSchema,
    sourceRouteId: routeIdSchema,
    targetUid: routeIdSchema,
    targetRouteId: routeIdSchema,
    routeTypeId: routeIdSchema,
    targetDeviceTypeCode: z.literal(21),
    sourceItemCount: z.int().positive(),
    targetItemCount: z.int().nonnegative(),
    previewSha256: z.string().regex(/^[a-f0-9]{64}$/i),
    expectedItems: z.array(itemSchema).min(1),
    outOfRangeFulcrums: z.array(routeIdSchema),
})
const previewSchema = resultSchema.extend({
    readOnly: z.literal(true),
    databaseWritePerformed: z.literal(false),
})
const applySchema = resultSchema.extend({
    readOnly: z.literal(false),
    databaseWritePerformed: z.boolean(),
})

const staleMessage =
    'Маршрут источника или назначения изменился. Обновите данные и повторите загрузку.'

export class Std500WorkingBaseStaleError extends Error {
    constructor() {
        super(staleMessage)
    }
}

export class Std500WorkingBaseUncertainError extends Error {
    constructor() {
        super('Не удалось подтвердить замену маршрута. Проверьте сохранение.')
    }
}

function confirmedError(error: unknown) {
    if (error instanceof RequestContextChangedError) return error
    if (!(error instanceof ApiResponseError)) return null
    if (/STD500_WORKING_BASE_STALE/u.test(error.message)) return new Std500WorkingBaseStaleError()
    if (/STD500_WORKING_BASE_KIND_MISMATCH/u.test(error.message))
        return new Error('В источнике выберите тот же вид маршрута.')
    if (/STD500_WORKING_BASE_EMPTY_SOURCE/u.test(error.message))
        return new Error('В выбранном маршруте источника нет функций.')
    if (/STD500_WORKING_BASE_UNSUPPORTED_SOURCE/u.test(error.message))
        return new Error('Формат функций источника не поддерживает перенос.')
    if (
        /STD500_WORKING_BASE_UNSUPPORTED_TARGET|MEASUREMENT_ROUTE_REPLACEMENT_FULCRUM_COUNT_INVALID/u.test(
            error.message,
        )
    )
        return new Error('В текущий маршрут пока нельзя загрузить функции из рабочей базы.')
    if (/STD500_WORKING_BASE_OUT_OF_RANGE/u.test(error.message))
        return new Error('Подтвердите загрузку опор за пределами диапазона агрегата.')
    if (/неизвестный метод|метод.*не найден|unknown method|method.*not found/iu.test(error.message))
        return new Error('Сохранение исходного состава пока недоступно на сервере.')
    return null
}

type Scope = {sourceUid: number; sourceRouteId: number; targetUid: number; targetRouteId: number}
export type ExactStd500WorkingBasePlan = {
    scope: Scope
    base: MeasureRoute
    preview: z.infer<typeof previewSchema>
}

async function currentTarget(base: MeasureRoute, current: () => boolean) {
    return (await routesRepository.getRoutes(base.uid, current)).find(({id}) => id === base.id)
}

function sortedFunctions(
    items: readonly {
        tagAddr: string | null
        enabled: boolean
        sortOrder: number
        measurementConfig: unknown
    }[],
) {
    return items
        .map(({tagAddr, enabled, sortOrder, measurementConfig}) =>
            fingerprint({tagAddr, enabled, sortOrder, measurementConfig}),
        )
        .sort()
}

async function verify(
    plan: ExactStd500WorkingBasePlan,
    current: () => boolean,
    reportMismatch = false,
) {
    try {
        const saved = await currentTarget(plan.base, current)
        if (
            !saved ||
            saved.routeTypeId !== plan.base.routeTypeId ||
            saved.name !== plan.base.name ||
            saved.raw.targetDeviceTypeCode !== plan.preview.targetDeviceTypeCode ||
            fingerprint(sortedFunctions(saved.items)) !==
                fingerprint(sortedFunctions(plan.preview.expectedItems))
        )
            throw reportMismatch
                ? new RouteCopyVerificationMismatch(saved)
                : new Std500WorkingBaseUncertainError()
        return saved
    } catch (error) {
        if (
            error instanceof RequestContextChangedError ||
            error instanceof RouteCopyVerificationMismatch
        )
            throw error
        throw new Std500WorkingBaseUncertainError()
    }
}

/** Проверяет и сохраняет полный исходный состав через серверную операцию рабочей базы. */
export const std500WorkingBaseRepository = {
    async preview(base: MeasureRoute, source: MeasureRoute, current: () => boolean) {
        if (base.routeTypeId !== source.routeTypeId)
            throw new Error('В источнике выберите тот же вид маршрута.')
        const scope = {
            sourceUid: source.uid,
            sourceRouteId: source.id,
            targetUid: base.uid,
            targetRouteId: base.id,
        }
        try {
            const live = await currentTarget(base, current)
            if (!live || fingerprint(live) !== fingerprint(base))
                throw new Std500WorkingBaseStaleError()
            const preview = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.previewStd500WorkingBaseRoute,
                    data: scope,
                },
                (payload) => parseSchema(previewSchema, payload),
                {isCurrent: current},
            )
            if (
                preview.sourceUid !== scope.sourceUid ||
                preview.sourceRouteId !== scope.sourceRouteId ||
                preview.targetUid !== scope.targetUid ||
                preview.targetRouteId !== scope.targetRouteId ||
                preview.routeTypeId !== base.routeTypeId ||
                preview.targetItemCount !== base.items.length ||
                preview.sourceItemCount !== source.items.length ||
                preview.sourceItemCount !== preview.expectedItems.length
            )
                throw new Std500WorkingBaseStaleError()
            const after = await currentTarget(base, current)
            if (!after || fingerprint(after) !== fingerprint(base))
                throw new Std500WorkingBaseStaleError()
            return {scope, base, preview} satisfies ExactStd500WorkingBasePlan
        } catch (error) {
            if (error instanceof Std500WorkingBaseStaleError) throw error
            throw confirmedError(error) ?? new Error('Не удалось проверить источник и назначение.')
        }
    },

    async apply(
        plan: ExactStd500WorkingBasePlan,
        confirmed: boolean,
        canWrite: () => boolean,
        current: () => boolean = canWrite,
    ) {
        if (!canWrite()) throw new RequestContextChangedError()
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.applyStd500WorkingBaseRoute,
                    data: {
                        ...plan.scope,
                        expectedPreviewSha256: plan.preview.previewSha256,
                        ...(confirmed ? {confirmOutOfRange: true} : {}),
                    },
                },
                (payload) => {
                    const result = resultSchema.parse(parseSchema(applySchema, payload))
                    if (fingerprint(result) !== fingerprint(resultSchema.parse(plan.preview)))
                        throw new Std500WorkingBaseUncertainError()
                },
                {isCurrent: canWrite},
            )
        } catch (error) {
            const rejected =
                error instanceof RequestContextChangedError ? null : confirmedError(error)
            if (rejected) throw rejected
        }
        try {
            return await verify(plan, current)
        } catch (error) {
            // Отмена чтения после отправки записи также требует проверки.
            if (error instanceof RequestContextChangedError)
                throw new Std500WorkingBaseUncertainError()
            throw error
        }
    },

    verify,
}
