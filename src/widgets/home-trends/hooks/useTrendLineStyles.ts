import {useState} from 'react'

import {readLineStyles, saveLineStyles, type LineStyle} from '../model/trend-line-styles'

/** Восстанавливает оформление графика пользователя и сохраняет подтверждённую правку линии. */
export function useTrendLineStyles(userId?: number) {
    const [styles, setStyles] = useState(() => readLineStyles(userId))
    const [editing, setEditing] = useState<{label: string; color: string}>()

    function save(value: LineStyle) {
        if (!editing) return
        const next = new Map(styles).set(editing.label, value)
        saveLineStyles(userId, next)
        setStyles(next)
        setEditing(undefined)
    }

    return {
        styles,
        edit: setEditing,
        dialog: editing && {
            label: editing.label,
            color: editing.color,
            initial: styles.get(editing.label),
            onSave: save,
            onClose: () => setEditing(undefined),
        },
    }
}
