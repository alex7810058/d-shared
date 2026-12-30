import {useState, type Dispatch, type MouseEvent, type SetStateAction} from 'react'

import {restrictSpectraSelection, selectSpectraRange, type SpectraSelection} from '../utils/utils'

const empty: SpectraSelection = {keys: [], anchor: null, active: null}

export function useSpectraSelection(
    visible: string[],
    {
        defaultKey,
        retainHidden = false,
        state,
    }: {
        defaultKey?: string
        retainHidden?: boolean
        state?: [SpectraSelection | null, Dispatch<SetStateAction<SpectraSelection | null>>]
    } = {},
) {
    const localState = useState<SpectraSelection | null>(null)
    const [selection, setSelection] = state ?? localState
    const initial = defaultKey
        ? {keys: [defaultKey], anchor: defaultKey, active: defaultKey}
        : empty
    const current = selection ? restrictSpectraSelection(selection, visible) : initial
    if (
        !retainHidden &&
        selection &&
        (selection.keys.length !== current.keys.length ||
            selection.anchor !== current.anchor ||
            selection.active !== current.active)
    ) {
        setSelection(current)
    }

    function select(key: string, event: MouseEvent, checkbox = false) {
        const additive = event.ctrlKey || event.metaKey
        const action = event.shiftKey
            ? additive
                ? 'extend'
                : 'range'
            : additive || checkbox
              ? 'toggle'
              : 'single'
        setSelection((previous) => {
            const prior = previous ?? initial
            const next = selectSpectraRange(prior, visible, key, action)
            if (!retainHidden || (action !== 'toggle' && action !== 'extend')) return next
            const visibleKeys = new Set(visible)
            return {
                ...next,
                keys: [...next.keys, ...prior.keys.filter((item) => !visibleKeys.has(item))],
            }
        })
    }

    return {
        keys: new Set(current.keys),
        active: current.active,
        select,
        selectSingle: (key: string) => setSelection({keys: [key], anchor: key, active: key}),
        clear: () => setSelection(empty),
        reset: () => setSelection(null),
    }
}

export type SpectraListSelection = ReturnType<typeof useSpectraSelection>
