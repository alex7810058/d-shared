import {useQuery} from '@tanstack/react-query'
import {z} from 'zod'

import {resources} from '@/entities/machine-properties'
import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

import {masterShaftSelectionSchema} from '../model/aggregate-properties'

export const aggregatePropertiesSchema = masterShaftSelectionSchema.extend({
    ...resources,
    unitid: z.string(),
    tcatalog: z.string().nullish(),
    name: z.string(),
    isVertical: z.boolean(),
    sourceEtalon: z.object({etalonId: z.int().positive(), revision: z.int().positive()}).nullish(),
    propertiesPersisted: z.boolean(),
    rawMaxInspectIntervalDays: z.number().int().min(0).max(32767),
    properties: masterShaftSelectionSchema.shape.properties.extend({
        templateName: z.string().nullable(),
        maxInspectIntervalDays: z.number(),
        monitoring: z.boolean(),
        reportId: z.number(),
        sourceTemplateUnitId: z.number().nullable(),
    }),
    availableMasterShafts: z.array(
        masterShaftSelectionSchema.shape.availableMasterShafts.element.extend({
            blockId: z.string(),
        }),
    ),
    warnings: z.array(z.string()),
})
/** Загружает свойства сохранённого агрегата по контракту R2. */
export function useAggregateProperties(id: number) {
    return useQuery({
        queryKey: queryKeys.database.aggregateProperties(id),
        refetchOnMount: 'always',
        retry: false,
        queryFn: () =>
            diezApi.request(
                {iface: apiIfaces.unit, method: apiMethods.getProperties, data: {id}},
                (value) => {
                    const result = aggregatePropertiesSchema.parse(value)
                    if (result.id !== id) throw Error('Ответ относится к другому агрегату')
                    return result
                },
            ),
    })
}

export function legacyTemplateId(tcatalog?: string | null) {
    return (tcatalog ?? '').split(' - ', 1)[0]!.trim()
}

/** Загружает исходный идентификатор эталона из записи агрегата. */
export function useAggregateTemplate(id: number, enabled: boolean) {
    return useQuery({
        enabled,
        queryKey: queryKeys.database.aggregateTemplate(id),
        retry: false,
        queryFn: () =>
            diezApi.request(
                {iface: apiIfaces.unit, method: apiMethods.getOne, data: {id}},
                (value) => {
                    const row = z
                        .object({id: z.number(), tcatalog: z.string().nullable().optional()})
                        .parse(value)
                    if (row.id !== id) throw Error('Ответ относится к другому агрегату')
                    return legacyTemplateId(row.tcatalog)
                },
            ),
    })
}
