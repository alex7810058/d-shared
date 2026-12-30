import type {KeyboardEvent} from 'react'

import type {EquipmentNode} from '../model/equipment'
import type {TreeClipboard} from '../model/tree-clipboard'

/** Обрабатывает сочетания Legacy только на кнопке конкретной строки дерева. */
export function treeClipboardKey(
    event: KeyboardEvent<HTMLButtonElement>,
    clipboard: TreeClipboard,
    node: EquipmentNode,
    standard: boolean,
) {
    if (event.altKey || event.metaKey || event.repeat || clipboard.busy) return
    const ctrl = event.ctrlKey && !event.shiftKey
    const copy = ctrl && (event.code === 'KeyC' || event.code === 'Insert')
    const paste =
        (ctrl && event.code === 'KeyV') ||
        (!event.ctrlKey && event.shiftKey && event.code === 'Insert')
    const id = Number(node.sourceId)
    if (!Number.isSafeInteger(id) || id <= 0) return
    if (copy && node.kind === 'unit' && (!standard || node.revision)) {
        event.preventDefault()
        void clipboard.copy(id, standard ? node.revision : undefined)
    }
    if (
        !paste ||
        (!clipboard.hasSource && !(clipboard.hasBlock && !standard && node.kind === 'unit'))
    )
        return
    const after = node.kind === 'unit' ? id : null
    const parent =
        node.kind === 'placement'
            ? id
            : node.parentId === null
              ? null
              : Number(node.parentId.replace(/^placement:(standard:)?/, ''))
    if (parent !== null && (!Number.isSafeInteger(parent) || parent <= 0)) return
    if (standard) {
        event.preventDefault()
        void clipboard.paste({kind: 'standard', parentCategoryId: parent, afterEtalonId: after})
    } else if (parent !== null) {
        event.preventDefault()
        void clipboard.paste({kind: 'unit', placementId: parent, afterUnitId: after})
    }
}
