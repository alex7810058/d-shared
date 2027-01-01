import {cancelShaftDraft} from '../utils/shaft-card'
import type {DraftItem} from '../utils/utils'
import type {AggregateEditorState} from './useAggregateEditor'
import {useCardSnapshot} from './useCardSnapshot'

/** Управляет подтверждением и отменой локального редактирования вала. */
export function useShaftCard(
    editor: AggregateEditorState,
    item: DraftItem,
    initiallyOpen: boolean,
) {
    const {snapshot, added, edit, confirm} = useCardSnapshot(editor, 'shafts', item, initiallyOpen)
    const cancel = () => {
        if (added) {
            editor.cancelAddition('shafts', item.id)
            return
        }
        editor.change(cancelShaftDraft(editor.draft, item.id, snapshot))
        confirm()
    }
    return {editing: snapshot !== null, edit, confirm, cancel}
}
