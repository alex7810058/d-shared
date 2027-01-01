import type {SchemeObject} from '@/entities/diagnosis'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {nestedItems} from './nested-elements'
import {itemBlock, referenceValue, type DraftItem} from './utils'

function unique(rows: DraftItem[], id: string) {
    const matches = rows.filter((row) => row.id === id && id !== '__fp__')
    return matches.length === 1 ? matches[0] : undefined
}

/** Ищет ровно одну деталь и её блок в перечитанной конфигурации. */
export function schemeObject(unit: AggregateDraft, target: SchemeObject) {
    const {id, kind} = target
    const item =
        kind === 'supplement'
            ? unique(nestedItems(unit.supplements), id)
            : unique(
                  unit[
                      (
                          {
                              block: 'blocks',
                              shaft: 'shafts',
                              transmission: 'transmissions',
                              fulcrum: 'fulcrums',
                          } as const
                      )[kind]
                  ],
                  id,
              )
    if (!item) return
    const owner =
        kind === 'supplement'
            ? unique(unit.shafts, referenceValue(item.shaft ?? item.shaftId))
            : item
    const blockId =
        kind === 'block'
            ? id
            : kind === 'fulcrum'
              ? itemBlock(unit, item)
              : referenceValue(owner?.block ?? owner?.blockId)
    const block = unique(unit.blocks, blockId)
    if (block) return {item, block}
}
