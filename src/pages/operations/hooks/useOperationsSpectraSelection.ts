import {useEffect, useMemo, useState, type Dispatch, type MouseEvent, type SetStateAction} from 'react'

import {
    restrictSpectraSelection,
    selectSpectraRange,
    type SpectraSelection,
} from '@/features/measurement-selection/utils/utils'

const empty: SpectraSelection = {keys: [], anchor: null, active: null}

function sameSelection(left: SpectraSelection, right: SpectraSelection): boolean {
    return (
        left.anchor === right.anchor &&
        left.active === right.active &&
        left.keys.length === right.keys.length &&
        left.keys.every((key, index) => key === right.keys[index])
    )
}

export function useOperationsSpectraSelection(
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
    const initial = useMemo<SpectraSelection>(
        () =>
            defaultKey
                ? {keys: [defaultKey], anchor: defaultKey, active: defaultKey}
                : empty,
        [defaultKey],
    )
    const current = useMemo(
        () => restrictSpectraSelection(selection ?? initial, visible),
        [initial, selection, visible],
    )

    useEffect(() => {
        if (!retainHidden && selection && !sameSelection(selection, current)) {
            setSelection(current)
        }
    }, [current, retainHidden, selection, setSelection])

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
