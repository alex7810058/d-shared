import {useState} from 'react'

import type {DraftItem} from '../utils/utils'
import type {AggregateEditorState} from './useAggregateEditor'

type Snapshot = {revision: number; item: DraftItem; added?: boolean}

/** До первой записи отменяет добавление. После записи восстанавливает перечитанную карточку. */
export function useCardSnapshot(
    editor: AggregateEditorState,
    collection: 'shafts' | 'fulcrums',
    item: DraftItem,
    initiallyOpen: boolean,
) {
    const revision = editor.saveRevision
    const [opening, setOpening] = useState<Snapshot | null>(() =>
        initiallyOpen ? {revision, item, added: true} : null,
    )
    const current = opening?.revision === revision
    return {
        snapshot: !opening
            ? null
            : current
              ? opening.item
              : (editor.baseline[collection].find((row) => row.id === item.id) ?? item),
        added: current ? opening.added : undefined,
        edit: () => setOpening({revision, item: structuredClone(item)}),
        confirm: () => {
            if (current && opening.added) editor.confirmAddition(collection, item.id)
            setOpening(null)
        },
    }
}
