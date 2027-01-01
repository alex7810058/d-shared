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
import {manualRouteDevices} from '../../../model/creation'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {RouteCopyVerificationMismatch} from '../../../utils/route-copy-verification'
import {routeEditorDeviceState} from '../../../utils/route-legacy-actions'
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
    targetDeviceTypeCode: z.literal([16, 22]),
    sourceItemCount: z.int().positive(),
    targetItemCount: z.int().nonnegative(),
    previewSha256: z.string().regex(/^[a-f0-9]{64}$/i),
    outOfRangeFulcrums: z.array(routeIdSchema),
    expectedItems: z.array(itemSchema).min(1),
})
const previewSchema = resultSchema.extend({
    readOnly: z.literal(true),
    databaseWritePerformed: z.literal(false),
})
const applySchema = resultSchema.extend({
    readOnly: z.literal(false),
    databaseWritePerformed: z.boolean(),
})

export type ManualWorkingBasePlan = {base: MeasureRoute; preview: z.infer<typeof previewSchema>}

/** Источник, назначение или согласованный состав поменялись. */
export class ManualWorkingBaseStaleError extends Error {
    constructor() {
        super('Маршрут источника или назначения изменился. Подготовьте замену заново.')
    }
}

/** Результат записи нужно сверить повторным чтением. */
export class ManualWorkingBaseUncertainError extends Error {
    constructor() {
        super('Не удалось подтвердить замену маршрута. Проверьте сохранение.')
    }
}

function confirmedError(error: unknown) {
    if (!(error instanceof ApiResponseError)) return null
    const message = error.message
    if (/MANUAL_WORKING_BASE_STALE/u.test(message)) return new ManualWorkingBaseStaleError()
    if (/MANUAL_WORKING_BASE_EMPTY_SOURCE/u.test(message))
        return new Error('В агрегате источника нет функций открытого вида маршрута.')
    if (/MANUAL_WORKING_BASE_AMBIGUOUS_SOURCE/u.test(message))
        return new Error('У агрегата источника несколько маршрутов открытого вида.')
    if (/MANUAL_WORKING_BASE_UNSUPPORTED_SOURCE/u.test(message))
        return new Error('Формат функций источника не поддерживает перенос.')
    if (/MANUAL_WORKING_BASE_UNSUPPORTED_TARGET|FULCRUM_COUNT_INVALID/u.test(message))
        return new Error('Для текущего маршрута замена из рабочей базы недоступна.')
    if (/MANUAL_WORKING_BASE_OUT_OF_RANGE/u.test(message))
        return new Error('Подтвердите загрузку функций опор за пределами диапазона агрегата.')
    if (/MANUAL_WORKING_BASE_REQUEST_INVALID/u.test(message))
        return new Error('Проверьте выбранный источник и повторите загрузку.')
    if (/MANUAL_WORKING_BASE_(?:WRITE_FAILED|READBACK_FAILED|ITEM_ID_EXHAUSTED)/u.test(message))
        return new Error('Сервер отклонил замену. Состав маршрута не изменён.')
    if (/неизвестный метод|метод.*не найден|unknown method|method.*not found/iu.test(message))
        return new Error('Загрузка маршрута из рабочей базы пока недоступна на сервере.')
    return null
}

async function readTarget({uid, id}: MeasureRoute, current: () => boolean) {
    if (!current()) throw new RequestContextChangedError()
    const routes = await routesRepository.getRoutes(uid, current)
    if (!current()) throw new RequestContextChangedError()
    return routes.find((route) => route.id === id)
}

function composition(
    items: readonly (Pick<RouteItem, 'tagAddr' | 'enabled' | 'sortOrder'> & {
        measurementConfig: unknown
    })[],
) {
    return items
        .map(({tagAddr, enabled, sortOrder, measurementConfig}) =>
            fingerprint({tagAddr, enabled, sortOrder, measurementConfig}),
        )
        .sort()
        .join('\n')
}

async function verify(
    {base, preview}: ManualWorkingBasePlan,
    current: () => boolean,
    reportMismatch = false,
) {
    try {
        const saved = await readTarget(base, current)
        if (
            !saved ||
            saved.routeTypeId !== base.routeTypeId ||
            saved.name !== base.name ||
            saved.raw.targetDeviceTypeCode !== preview.targetDeviceTypeCode ||
            composition(saved.items) !== composition(preview.expectedItems)
        )
            throw reportMismatch
                ? new RouteCopyVerificationMismatch(saved)
                : new ManualWorkingBaseUncertainError()
        return saved
    } catch (error) {
        if (
            error instanceof RequestContextChangedError ||
            error instanceof RouteCopyVerificationMismatch
        )
            throw error
        throw new ManualWorkingBaseUncertainError()
    }
}

/** Подготавливает и применяет замену одного вида маршрута СТД-510 или Falcon. */
export const manualWorkingBaseRepository = {
    async preview(base: MeasureRoute, sourceUid: number, current: () => boolean) {
        const {family} = routeEditorDeviceState(base, undefined)
        const targetCode =
            base.raw.targetDeviceTypeCode ?? (family && manualRouteDevices[family].code)
        try {
            const preview = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.previewManualWorkingBaseRoute,
                    data: {sourceUid, targetUid: base.uid, targetRouteId: base.id},
                },
                (response) => parseSchema(previewSchema, response),
                {isCurrent: current},
            )
            const live = await readTarget(base, current)
            if (
                !live ||
                fingerprint(live) !== fingerprint(base) ||
                preview.sourceUid !== sourceUid ||
                preview.targetUid !== base.uid ||
                preview.targetRouteId !== base.id ||
                preview.routeTypeId !== base.routeTypeId ||
                preview.targetDeviceTypeCode !== targetCode ||
                preview.targetItemCount !== base.items.length ||
                preview.sourceItemCount !== preview.expectedItems.length
            )
                throw new ManualWorkingBaseStaleError()
            return {base, preview} satisfies ManualWorkingBasePlan
        } catch (error) {
            if (
                error instanceof RequestContextChangedError ||
                error instanceof ManualWorkingBaseStaleError
            )
                throw error
            throw confirmedError(error) ?? new Error('Не удалось подготовить загрузку маршрута.')
        }
    },
    async apply(
        plan: ManualWorkingBasePlan,
        confirmOutOfRange: boolean,
        canWrite: () => boolean,
        current: () => boolean,
    ) {
        if (!canWrite()) throw new RequestContextChangedError()
        const {sourceUid, sourceRouteId, targetUid, targetRouteId, previewSha256} = plan.preview
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.applyManualWorkingBaseRoute,
                    data: {
                        sourceUid,
                        sourceRouteId,
                        targetUid,
                        targetRouteId,
                        expectedPreviewSha256: previewSha256,
                        confirmOutOfRange,
                    },
                },
                (response) => {
                    const actual = resultSchema.parse(parseSchema(applySchema, response))
                    if (fingerprint(actual) !== fingerprint(resultSchema.parse(plan.preview)))
                        throw new ManualWorkingBaseUncertainError()
                },
                {isCurrent: canWrite},
            )
        } catch (error) {
            const rejection = confirmedError(error)
            if (rejection) throw rejection
        }
        try {
            return await verify(plan, current)
        } catch {
            throw new ManualWorkingBaseUncertainError()
        }
    },
    verify,
}
