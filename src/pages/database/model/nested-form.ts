import {z} from 'zod'

import {bearingRollingGeometryFields, bearingSlideGeometryFields} from '@/features/bearing-editor'

import {supplementError} from '../utils/supplement'

const item = z.looseObject({id: z.string()})
const geometry = [...bearingRollingGeometryFields, ...bearingSlideGeometryFields]

const bearing = item.refine(
    (row) =>
        Boolean(row.catalogItemId) ||
        (typeof row.ciid === 'string' && !!row.ciid.trim()) ||
        geometry.some(([key]) => Number(row[key])),
    'Выберите подшипник перед сохранением',
)

const supplement = item.check(({value, issues}) => {
    const message = supplementError(value)
    if (message) issues.push({code: 'custom', input: value, message})
})

export const nestedFormSchemas = {
    bearings: z.object({item: bearing}),
    supplements: z.object({item: supplement}),
}
export type NestedKind = keyof typeof nestedFormSchemas
export type NestedForm = z.infer<(typeof nestedFormSchemas)[NestedKind]>
