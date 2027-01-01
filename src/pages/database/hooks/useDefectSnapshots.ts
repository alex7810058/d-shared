import {useEffect, useRef} from 'react'

import {unlinkDefectFulcrums} from '../utils/defect-fulcrums'
import type {DraftItem} from '../utils/utils'

type Snapshot = {item: DraftItem; points: Set<string>}

/** Запоминает дефект при открытии и исключает из снимка удалённые за время правки опоры. */
export function useDefectSnapshots(
    selected: DraftItem | undefined,
    fulcrums: DraftItem[],
    revision: number,
) {
    const snapshots = useRef(new Map<string, Snapshot | null>())
    useEffect(() => {
        snapshots.current.clear()
    }, [revision])
    useEffect(() => {
        if (selected && !snapshots.current.has(selected.id))
            snapshots.current.set(selected.id, {
                item: structuredClone(selected),
                points: new Set(fulcrums.map((point) => point.id)),
            })
    }, [fulcrums, revision, selected])

    return {
        forget: (id: string) => snapshots.current.delete(id),
        markNew: (id: string) => snapshots.current.set(id, null),
        restore: (id: string) => {
            const snapshot = snapshots.current.get(id)
            if (!snapshot) return snapshot
            const removed = new Set(snapshot.points)
            for (const point of fulcrums) removed.delete(point.id)
            return unlinkDefectFulcrums(snapshot.item, removed)
        },
    }
}
