import {useEffect, useRef, useState} from 'react'

import type {RouteDraftModel} from '../../../hooks/useRouteDraft'
import type {
    EditorForm,
    EditorMutation,
    EditorTarget,
    Std500Mode,
    Std500Replacement,
} from '../../../model/editor-mutation'
import type {RouteTreeView} from '../../../model/tree-view'
import type {RouteTreeCommand} from '../../../utils/route-tree-actions'
import {selectionAfterDelete, unwrap} from '../../../utils/utils'
import {editorRouteSnapshot} from '../api/editor-mutation-repository'
import {changeStd500ItemMode, changeStd500ItemName, editorFormForItem} from '../utils/editor-forms'
import {std500ReplacementItems} from '../utils/std500-fulcrum'

/** Связывает команды дерева, правую форму и выбор функции после серверной нормализации. */
export function useStd500Editor(
    model: RouteDraftModel,
    itemId: number | undefined,
    select: (id: number | null) => void,
    restoredGroup?: RouteTreeView['group'],
) {
    const lastMode = useRef<Std500Mode>('Ordinary')
    const selectedItem = model.draft.items.find((item) => item.id === itemId)
    useEffect(() => {
        if (selectedItem) lastMode.current = editorFormForItem(selectedItem)?.mode ?? 'Ordinary'
    }, [selectedItem])
    const [formState, setFormState] = useState<{
        selection: number | undefined
        form: EditorForm
        group?: RouteTreeView['group']
    } | null>(null)
    const [formRevision, setFormRevision] = useState(0)
    const [replacement, setReplacement] = useState<Std500Replacement | null>(null)
    const [observedContext, setObservedContext] = useState({itemId, revision: model.revision})
    if (observedContext.itemId !== itemId || observedContext.revision !== model.revision) {
        setObservedContext({itemId, revision: model.revision})
        if (replacement !== null) setReplacement(null)
    }
    const [clipboards, setClipboards] = useState<
        Partial<Record<'fulcrum' | 'direction', ReturnType<typeof editorRouteSnapshot>['items']>>
    >({})
    const [clipboardKind, setClipboardKind] = useState<'fulcrum' | 'direction'>()
    const [chooseTarget, setChooseTarget] = useState(false)
    const [collision, setCollision] = useState<EditorMutation | null>(null)
    const [selection, setSelection] = useState<{
        id: number | null
        group?: RouteTreeView['group']
        revealGroup?: boolean
    } | null>(null)
    const appliedSelection = useRef(selection)
    // После возврата в раздел форма и дерево должны видеть одну и ту же ветку.
    const selectedGroup = selection?.group ?? restoredGroup
    useEffect(() => {
        if (
            !selection ||
            appliedSelection.current === selection ||
            model.formDirty ||
            model.mutating
        )
            return
        appliedSelection.current = selection
        select(selection.id)
    }, [selection, model.formDirty, model.mutating, select])
    const busy = model.saving || model.applyingStandard || model.mutating
    const disabled = !model.std500 || !!model.reason || busy || model.formDirty
    function command(action: RouteTreeCommand, target: EditorTarget) {
        if (disabled) return
        if (action === 'paste' && target.kind === 'route' && clipboardKind) {
            setChooseTarget(true)
            return
        }
        if (
            (action === 'copy' || action === 'paste') &&
            (target.kind === 'fulcrum' || target.kind === 'direction')
        ) {
            if (action === 'copy') {
                const items = editorRouteSnapshot(model.draft).items.filter((item) => {
                    const body = unwrap(item.measurementConfig)?.body
                    return (
                        body?.fulcrumNo === target.fulcrumNo &&
                        (target.kind === 'fulcrum' || body.direction === target.direction)
                    )
                })
                setClipboards((previous) => ({...previous, [target.kind]: structuredClone(items)}))
                setClipboardKind(target.kind)
            } else if (clipboards[target.kind]) {
                const mutation: EditorMutation = {
                    action: target.kind === 'fulcrum' ? 'paste-fulcrum' : 'paste-direction',
                    targetFulcrumNo: target.fulcrumNo,
                    ...(target.kind === 'direction' ? {targetDirection: target.direction} : {}),
                    clipboardItems: structuredClone(clipboards[target.kind]),
                }
                void paste(mutation)
            }
            return
        }
        if (action === 'delete') {
            const mutation: EditorMutation =
                target.kind === 'item'
                    ? {action: 'delete-item', targetItemId: target.itemId}
                    : target.kind === 'direction'
                      ? {
                            action: 'delete-direction',
                            targetFulcrumNo: target.fulcrumNo,
                            targetDirection: target.direction,
                        }
                      : target.kind === 'fulcrum'
                        ? {action: 'delete-fulcrum', targetFulcrumNo: target.fulcrumNo}
                        : {action: 'clear'}
            void deleteItems(mutation)
        } else if (action === 'add' && target.kind !== 'item') {
            setFormState({
                selection: itemId,
                group: selectedGroup,
                form: {
                    action:
                        target.kind === 'route'
                            ? 'add-fulcrum-standard'
                            : target.kind === 'fulcrum'
                              ? 'add-direction-standard'
                              : 'add-function',
                    fulcrumNo: target.kind === 'route' ? 1 : target.fulcrumNo,
                    direction: target.kind === 'direction' ? target.direction : 'Vert',
                    mode: target.kind === 'direction' ? lastMode.current : 'Ordinary',
                },
            })
            setFormRevision((value) => value + 1)
        }
    }
    async function paste(mutation: EditorMutation) {
        try {
            const previousIds = new Set(model.draft.items.map((item) => item.id))
            const result = await model.mutate(mutation, model.draft, true)
            if (result) {
                setCollision(null)
                const pasted = result.items.filter((item) => {
                    const body = unwrap(item.measurementConfig)?.body
                    return (
                        body?.fulcrumNo === mutation.targetFulcrumNo &&
                        (!mutation.targetDirection || body?.direction === mutation.targetDirection)
                    )
                })
                setSelection({
                    id:
                        pasted.find((item) => !previousIds.has(item.id))?.id ??
                        pasted[0]?.id ??
                        null,
                })
            }
        } catch (error) {
            if (error instanceof Error && /^STD500_PASTE_COLLISION:\d+/.test(error.message))
                setCollision(mutation)
        }
    }
    function pasteToTarget(fulcrumNo: number, direction: 'Vert' | 'Horz' | 'Axial') {
        if (!clipboardKind || !clipboards[clipboardKind]) return
        setChooseTarget(false)
        void paste({
            action: clipboardKind === 'fulcrum' ? 'paste-fulcrum' : 'paste-direction',
            targetFulcrumNo: fulcrumNo,
            ...(clipboardKind === 'direction' ? {targetDirection: direction} : {}),
            clipboardItems: structuredClone(clipboards[clipboardKind]),
        })
    }
    async function resolveCollision(action: 'replace' | 'allow-duplicate') {
        if (collision) await paste({...collision, collisionAction: action})
    }
    function edit(mode: Std500Mode) {
        if (!selectedItem || busy || (model.reason && !model.localEditOnly)) return
        const previous = editorFormForItem(selectedItem)
        if (!previous || previous.mode === mode) return
        model.updateItem(changeStd500ItemMode(selectedItem, mode))
    }
    function editName(name: string) {
        if (!selectedItem || busy || (model.reason && !model.localEditOnly)) return
        const next = changeStd500ItemName(selectedItem, name)
        if (next !== selectedItem) model.updateItem(next)
    }
    async function submit(form: EditorForm) {
        if (form.action === 'edit-function') return
        const displayName = form.action === 'add-function' ? form.displayName?.trim() : undefined
        const target: Std500Replacement =
            form.action === 'add-fulcrum-standard'
                ? {action: 'replace-fulcrum-standard', targetFulcrumNo: form.fulcrumNo}
                : form.action === 'add-direction-standard'
                  ? {
                        action: 'replace-direction-standard',
                        targetFulcrumNo: form.fulcrumNo,
                        targetDirection: form.direction,
                    }
                  : {
                        action: 'replace-function',
                        targetFulcrumNo: form.fulcrumNo,
                        targetDirection: form.direction,
                        mode: form.mode,
                        ...(displayName ? {displayName} : {}),
                    }
        if (std500ReplacementItems(model.draft, target).length) {
            setReplacement(target)
            return
        }
        const previousIds = new Set(model.draft.items.map((item) => item.id))
        const result = await model.mutate({
            action: form.action,
            targetFulcrumNo: form.fulcrumNo,
            targetDirection: form.direction,
            mode: form.mode,
            ...(displayName ? {displayName} : {}),
        })
        if (!result) return
        setFormState(null)
        if (form.action === 'add-fulcrum-standard') {
            setSelection({id: null, group: {kind: 'fulcrum', fulcrumNo: form.fulcrumNo}})
            return
        }
        const group = {
            kind: 'direction',
            fulcrumNo: form.fulcrumNo,
            direction: form.direction,
        } as const
        if (form.action === 'add-direction-standard') {
            setSelection({id: null, group})
            return
        }
        const selected = result.items.find((item) => {
            const body = unwrap(item.measurementConfig)?.body
            return (
                body?.fulcrumNo === form.fulcrumNo &&
                body.direction === form.direction &&
                body.mode === form.mode &&
                !previousIds.has(item.id)
            )
        })
        setSelection({id: selected?.id ?? null, group})
    }
    async function confirmReplacement() {
        if (!replacement || busy) return
        const result = await model.mutate(replacement)
        setReplacement(null)
        if (!result) return
        setFormState(null)
        if (replacement.action === 'replace-fulcrum-standard') {
            setSelection({
                id: null,
                group: {kind: 'fulcrum', fulcrumNo: replacement.targetFulcrumNo},
            })
            return
        }
        setSelection({
            id:
                replacement.action === 'replace-function'
                    ? (std500ReplacementItems(result, replacement)[0]?.id ?? null)
                    : null,
            group: {
                kind: 'direction',
                fulcrumNo: replacement.targetFulcrumNo,
                direction: replacement.targetDirection,
            },
        })
    }
    async function deleteItems(mutation: EditorMutation) {
        const result = await model.mutate(mutation)
        if (!result) return
        if (
            mutation.action === 'delete-item' &&
            itemId !== undefined &&
            mutation.targetItemId === itemId
        ) {
            setSelection({id: selectionAfterDelete(model.draft.items, itemId)})
            return
        }
        const previousIndex = model.draft.items.findIndex((item) => item.id === itemId)
        setSelection({
            id:
                result.items.find((item) => item.id === itemId)?.id ??
                result.items[Math.min(Math.max(0, previousIndex), result.items.length - 1)]?.id ??
                null,
        })
    }
    function cancelForm() {
        if (busy) return
        setFormState(null)
        model.setFormDirty(false)
        setFormRevision((value) => value + 1)
    }
    async function applyOperation(mutation: EditorMutation) {
        if (disabled) return
        const result = await model.mutate(mutation)
        if (!result) return false
        setFormState(null)
        setSelection({id: null})
        return true
    }
    return {
        applyOperation,
        command,
        clipboardKind,
        clipboardKinds: Object.keys(clipboards) as ('fulcrum' | 'direction')[],
        chooseTarget,
        setChooseTarget,
        pasteToTarget,
        collision,
        setCollision,
        resolveCollision,
        replacement,
        dismissReplacement: () => setReplacement(null),
        confirmReplacement,
        submit,
        edit,
        editName,
        disabled,
        busy,
        pendingForm: formState?.form,
        pendingFormVisible:
            !!formState &&
            (itemId !== undefined
                ? itemId === formState.selection
                : formState.group
                  ? JSON.stringify(formState.group) === JSON.stringify(selectedGroup)
                  : !selectedGroup),
        form:
            model.std500 && (!model.reason || model.localEditOnly)
                ? editorFormForItem(selectedItem)
                : null,
        formRevision,
        cancelForm,
        selectedGroup,
        revealGroup: selection?.revealGroup !== false,
        selectGroup: (group: NonNullable<RouteTreeView['group']>) => {
            const next = {id: null, group, revealGroup: false}
            appliedSelection.current = next
            setSelection(next)
            if (itemId !== undefined) select(null)
        },
        clearGroup: () => setSelection(null),
        restoreSelection: (id: number | null) => setSelection({id}),
    }
}
