import {z} from 'zod'

import {readBearings} from '../utils/bearing-links'
import {readBlock} from '../utils/block-parameters'
import {aggregateItemSchema} from './aggregate-item'

const schema = z.looseObject({
    id: z.number().int().positive(),
    deleted_at: z.string().nullable(),
    name: z.string(),
    blocks: z.array(aggregateItemSchema),
    shafts: z.array(aggregateItemSchema),
    fulcrums: z.array(aggregateItemSchema),
    transmissions: z.array(aggregateItemSchema),
})
export type AggregateConfiguration = z.infer<typeof schema>

export type {AggregateItem} from './aggregate-item'

/** Проверяет сохранённую конфигурацию и выбирает активный агрегат по ID. */
export function parseAggregateConfiguration(rows: unknown, id: number): AggregateConfiguration {
    const list = z.array(z.looseObject({id: z.number()})).parse(rows)
    const item = schema.parse(list.find((row) => row.id === id))
    if (item.deleted_at) throw Error('Агрегат удалён')
    item.blocks = item.blocks.map(readBlock)
    if (item.bearings != null) item.bearings = readBearings(item.bearings)
    return item
}
