import {useState} from 'react'

type Group = {ids: string[]; anchor: string}

/** Ведёт групповое выделение в пределах текущего блока и версии черновика. */
export function useDefectGroup(
    scope: string,
    rows: string[],
    selectedId: string | undefined,
    selectSingle: (id: string | undefined) => void,
) {
    const [state, setState] = useState<{scope: string; group: Group | null}>({
        scope,
        group: null,
    })
    const group = state.scope === scope ? state.group : null
    if (state.scope !== scope) setState({scope, group: null})

    const clearGroup = () => setState({scope, group: null})
    const selectRow = (id: string, ctrl: boolean, shift: boolean) => {
        const current = group?.ids ?? (selectedId === undefined ? [] : [selectedId])
        const anchor = group?.anchor ?? selectedId ?? id
        const from = rows.indexOf(anchor)
        let ids = [id]
        if (shift && from >= 0) {
            const to = rows.indexOf(id)
            ids = rows.slice(Math.min(from, to), Math.max(from, to) + 1)
        } else if (ctrl) {
            ids = current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
        }
        if (ids.length > 1) {
            setState({scope, group: {ids, anchor: shift ? anchor : id}})
        } else {
            clearGroup()
            selectSingle(ids[0])
        }
    }

    return {groupIds: group?.ids, clearGroup, selectRow}
}
