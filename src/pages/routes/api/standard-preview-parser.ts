import {z} from 'zod'

import {measureRouteItemSchema, routeReadHeaderSchema} from '@/entities/route'
import {apiMethods} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {MeasureRoute} from '../model/types'

/** Проверяет ответ генератора отдельно от строгого контракта чтения сохранённых маршрутов. */
export function parseStandardPreview(
    data: unknown,
    source: MeasureRoute,
): MeasureRoute & {warnings: string[]} {
    const itemSchema = measureRouteItemSchema.extend({id: z.int().negative()})
    const response = parseSchema(
        z.object({
            measureRoute: routeReadHeaderSchema.extend({
                id: z.literal(source.id),
                uid: z.literal(source.uid),
                routeTypeId: z.literal(source.routeTypeId),
                name: z.string(),
                items: z
                    .array(itemSchema)
                    .min(1)
                    .refine(
                        (items) => new Set(items.map((item) => item.id)).size === items.length,
                        'Повторяющиеся ID функций предпросмотра',
                    ),
            }),
            deviceWritePerformed: z.literal(false),
            saveMethod: z.literal(apiMethods.std500RouteSaveRequest),
            saveRouteContractVersion: z.literal(1),
            warnings: z.array(z.string()),
            cleared: z.literal(false),
        }),
        data,
        'Некорректный ответ генератора СТД-500',
    )
    const raw = response.measureRoute
    return {
        id: raw.id,
        uid: raw.uid,
        routeTypeId: raw.routeTypeId,
        name: raw.name,
        items: raw.items.map((item) => ({...item, tagAddr: item.tagAddr ?? null, raw: item})),
        raw,
        warnings: response.warnings,
    }
}
