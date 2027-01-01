import {useEffect, useRef} from 'react'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {cancelNewFulcrums} from '../utils/cancel-fulcrums'
import {cancelNewShaft} from '../utils/shaft-card'

type Collection = 'shafts' | 'fulcrums'

/** Обновляет снимки ещё открытых карточек, чтобы повторная отмена не возвращала уже отменённый элемент. */
export function useDraftAdditions(revision: number) {
    const pending = useRef(new Map<string, AggregateDraft>())
    useEffect(() => {
        pending.current.clear()
    }, [revision])
    return {
        remember: (before: AggregateDraft, next: AggregateDraft) => {
            for (const key of ['shafts', 'fulcrums'] as const) {
                for (const row of next[key].slice(before[key].length))
                    pending.current.set(key + ':' + row.id, next)
            }
        },
        confirm: (key: Collection, id: string) => {
            pending.current.delete(key + ':' + id)
        },
        cancel: (draft: AggregateDraft, key: Collection, id: string) => {
            const added = pending.current.get(key + ':' + id)
            if (!added) throw Error('Не удалось восстановить состав до добавления.')
            const undo = (unit: AggregateDraft) =>
                key === 'shafts'
                    ? cancelNewShaft(unit, id, added)
                    : cancelNewFulcrums(unit, new Set([id]), added)
            const next = undo(draft)
            const remaining = new Set<string>()
            for (const collection of ['shafts', 'fulcrums'] as const) {
                for (const row of next[collection]) remaining.add(collection + ':' + row.id)
            }
            // У вала и двух созданных с ним опор общий снимок.
            const updated = new Map<AggregateDraft, AggregateDraft>()
            for (const [card, snapshot] of pending.current) {
                if (!remaining.has(card)) pending.current.delete(card)
                else if (snapshot !== added && snapshot[key].some((row) => row.id === id)) {
                    const result = updated.get(snapshot) ?? undo(snapshot)
                    updated.set(snapshot, result)
                    pending.current.set(card, result)
                }
            }
            return next
        },
    }
}
