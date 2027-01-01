import {z} from 'zod'

export const aggregateItemSchema = z.looseObject({id: z.string().min(1)})
export type AggregateItem = z.infer<typeof aggregateItemSchema>
