import type {z} from 'zod'

import {blockPicturesSchema as pictures} from '@/entities/aggregate'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {sameConfiguration} from './configuration'
import type {DraftItem} from './utils'

export {blockPictures} from '@/entities/aggregate'

type Pictures = z.infer<typeof pictures>
export type PictureKind = keyof Pictures
/** Собирает изменения рисунков блоков с прежними значениями для проверки при записи. */
export function blockPictureEdits(original: AggregateDraft, draft: AggregateDraft) {
    const saved = new Map(original.blocks.map((block) => [block.id, block]))
    return draft.blocks.flatMap((block) => {
        const current = pictures.parse(block.diesBlockPicturesV1 ?? {})
        const previous = pictures.parse(saved.get(block.id)?.diesBlockPicturesV1 ?? {})
        return (Object.keys(current) as PictureKind[]).flatMap((kind) =>
            sameConfiguration(previous[kind], current[kind])
                ? []
                : [
                      {
                          blockId: block.id,
                          kind,
                          expected: previous[kind] ?? null,
                          value: current[kind],
                      },
                  ],
        )
    })
}

/** Отделяет состав блоков от рисунков, которые сохраняются отдельными правками. */
export function withoutBlockPictures(blocks: DraftItem[]) {
    return blocks.map((block) => {
        const copy = {...block}
        delete copy.diesBlockPicturesV1
        return copy
    })
}
