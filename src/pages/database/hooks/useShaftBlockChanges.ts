import {useEffect, useRef} from 'react'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {itemBlock, referenceValue, type DraftItem} from '../utils/utils'

const starts = ['first_shaft', 'first_fulcrum'] as const
type Start = (typeof starts)[number]
type Change = {
    starts: Partial<Record<Start, unknown>>
    types: {shaftId: string; value: unknown}[]
}

/** Запоминает только автоматические правки блока до подтверждения состава или общей отмены. */
export function useShaftBlockChanges(revision: number) {
    const changes = useRef(new Map<string, Change>())
    useEffect(() => {
        changes.current.clear()
    }, [revision])
    const track = (id: string): Change => {
        const current = changes.current.get(id) ?? {starts: {}, types: []}
        changes.current.set(id, current)
        return current
    }
    return {
        add(before: DraftItem, next: AggregateDraft) {
            const block = next.blocks.find((row) => row.id === before.id)
            if (!block) return
            const entry = track(before.id)
            for (const key of starts) {
                if (before[key] !== block[key]) entry.starts[key] = before[key]
            }
        },
        anchor(before: DraftItem, next: AggregateDraft, shaftId: string) {
            const after = next.blocks.find((row) => row.id === before.id)
            if (!after || referenceValue(after.type) === referenceValue(before.type)) return
            const {types} = track(before.id)
            if (!types.length) types.push({shaftId: '', value: before.type})
            types.push({shaftId, value: after.type})
        },
        manual(id: string, key: string) {
            const entry = changes.current.get(id)
            if (!entry) return
            if (key === 'type') entry.types = []
            if (key === 'first_shaft' || key === 'first_fulcrum') delete entry.starts[key]
        },
        restore(next: AggregateDraft, blockId: string, shaftId: string) {
            const blocks = next.blocks.map((block) => {
                if (block.id !== blockId) return block
                const entry = changes.current.get(block.id)
                if (!entry) return block
                const restored = {...block}
                const previous = entry.types.at(-1)
                entry.types = entry.types.filter((change) => change.shaftId !== shaftId)
                if (previous?.shaftId === shaftId) {
                    const value = entry.types.at(-1)?.value
                    if (value === undefined) delete restored.type
                    else restored.type = value
                }
                for (const key of starts) {
                    if (!Object.hasOwn(entry.starts, key)) continue
                    const rows = key === 'first_shaft' ? next.shafts : next.fulcrums
                    if (
                        rows.some((row) => row.id !== '__fp__' && itemBlock(next, row) === block.id)
                    )
                        continue
                    restored[key] = entry.starts[key]
                    delete entry.starts[key]
                }
                return restored
            })
            return {...next, blocks}
        },
    }
}
