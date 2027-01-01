import {useState} from 'react'

import type {RouteMenuActions} from '../../../utils/route-tree-actions'
import type {StandardGroupParent} from './useManualStandardGroupForm'

/** Открывает форму штатной группы из дерева только для текущего маршрута. */
export function useManualStandardGroupPicker(scope: string, enabled: boolean) {
    const [picker, setPicker] = useState<{scope: string; parent: StandardGroupParent}>()
    const parent = enabled && picker?.scope === scope ? picker.parent : undefined
    if (picker && !parent) setPicker(undefined)

    return {
        parent,
        close: () => setPicker(undefined),
        withTreeActions(actions: RouteMenuActions, blocked: boolean): RouteMenuActions {
            const disabled = actions.disabled || blocked
            return {
                ...actions,
                disabled,
                supports: (action, target) =>
                    action === 'add' && (target.kind === 'route' || target.kind === 'fulcrum')
                        ? enabled
                        : actions.supports?.(action, target) === true,
                command: (action, target) => {
                    if (
                        action === 'add' &&
                        (target.kind === 'route' || target.kind === 'fulcrum')
                    ) {
                        if (enabled && !disabled) setPicker({scope, parent: target})
                    } else actions.command(action, target)
                },
            }
        },
    }
}
