import {z} from 'zod'

import type {AggregateConfiguration, AggregateItem} from '../model/configuration'

const bitmap = z.object({fileName: z.string(), bitsBase64: z.string()})
export const blockPicturesSchema = z.object({
    functional: z.string().nullable().optional(),
    cinematic: z.string().nullable().optional(),
})
const inherited = z.object({
    blockSchemes: z
        .array(z.object({blockId: z.string(), role: z.string(), bitmap: bitmap.nullish()}))
        .optional(),
})
type Pictures = z.infer<typeof blockPicturesSchema>

/** Явное снятие в рабочей машине перекрывает рисунок исходного присваивания. */
export function blockPictures(unit: AggregateConfiguration, block: AggregateItem): Pictures {
    const source = inherited.safeParse(
        unit.dies_editable_pictures ?? unit.dies_etalon_full_assignment,
    )
    const result: Pictures = {}
    if (source.success) {
        for (const slot of source.data.blockSchemes ?? []) {
            if (slot.blockId !== block.id || !slot.bitmap) continue
            if (slot.role !== 'functional' && slot.role !== 'kinematic') continue
            const bits = slot.bitmap.bitsBase64
            const mime = bits.startsWith('iVBOR') ? 'png' : bits.startsWith('/9j/') ? 'jpeg' : 'bmp'
            result[slot.role === 'functional' ? 'functional' : 'cinematic'] =
                'data:image/' + mime + ';base64,' + bits
        }
    }
    return {...result, ...blockPicturesSchema.parse(block.diesBlockPicturesV1 ?? {})}
}
