import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {withoutBlockPictures} from '../utils/block-pictures'
import type {AggregateDraft} from './aggregate-draft-api'

const record = z.looseObject({id: z.string().min(1)})
const resolved = z.object({
    fulcrumId: z.string(),
    blockId: z.string(),
    number: z.number().int().positive(),
})
const preview = z.object({
    contractVersion: z.literal(1),
    uid: z.number(),
    fulcrums: z.array(resolved),
    fulcrumCount: z.number(),
    warnings: z.array(z.string()),
    databaseWritePerformed: z.literal(false),
    deviceWritePerformed: z.literal(false),
    unitTopologyForSave: z.object({
        blocks: z.array(record),
        shafts: z.array(record),
        fulcrums: z.array(record),
    }),
})

export const fulcrumApi = {
    async prepare(unit: Pick<AggregateDraft, 'id' | 'blocks' | 'shafts' | 'fulcrums'>) {
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.prepareAggregateFulcrums,
                data: {
                    unit: {
                        id: unit.id,
                        blocks: withoutBlockPictures(unit.blocks),
                        shafts: unit.shafts,
                        fulcrums: unit.fulcrums,
                    },
                },
            },
            (data) => {
                const result = preview.parse(data)
                if (result.uid !== unit.id || result.fulcrums.length !== result.fulcrumCount)
                    throw Error('Некорректный предпросмотр')
                return result
            },
        )
    },
}
