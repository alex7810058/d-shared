import {useEffect, useRef, useState} from 'react'
import {useForm} from 'react-hook-form'
import type {Blocker} from 'react-router'

import {useStd500Editor} from '../devices/std500/hooks/useStd500Editor'
import type {EditorMutation} from '../model/editor-mutation'
import type {ManualCreationProtection} from '../model/legacy-creation'
import type {RouteTreeView} from '../model/tree-view'
import type {MeasureRoute} from '../model/types'
import {useRouteDraft} from './useRouteDraft'
import {useRouteProtection, type RouteNavigation} from './useRouteProtection'

/** Связывает выбор функции, форму названия и действия редактора с локальным черновиком. */
export function useRouteEditor(
    route: MeasureRoute,
    functionId: number | null,
    selectFunction: (id: number | null) => void,
    mainRoute: boolean,
    analyzerMismatch: boolean,
    navigation: RouteNavigation,
    onSaved: (route: MeasureRoute, functionId: number | null, leavingPage?: boolean) => boolean,
    protect = true,
    creationProtection?: ManualCreationProtection,
    conversionReason = '',
    restoredGroup?: RouteTreeView['group'],
) {
    const model = useRouteDraft(
        route,
        mainRoute,
        analyzerMismatch,
        creationProtection,
        conversionReason,
    )
    useRouteProtection(
        navigation,
        model.dirty || (model.std500 && model.formDirty),
        model.saving || model.applyingStandard || model.mutating,
        model.formDirty && !model.std500,
        model.mutating,
        protect,
    )
    const [confirmReload, setConfirmReload] = useState(false)
    const [confirmStandard, setConfirmStandard] = useState(false)
    const [treeRevision, setTreeRevision] = useState(0)
    const {register} = useForm({values: {name: model.draft.name}})
    const item =
        model.draft.items.find((item) => item.id === functionId) ??
        model.draft.items.find(
            (item) => functionId !== null && item.id === model.idReplacements[functionId],
        )
    const serverEditor = useStd500Editor(
        model,
        item?.id,
        selectFunction,
        treeRevision === 0 ? restoredGroup : undefined,
    )
    const openedCreation = useRef<ManualCreationProtection['context'] | null>(null)
    useEffect(() => {
        if (
            !creationProtection ||
            route.id >= 0 ||
            serverEditor.disabled ||
            openedCreation.current === creationProtection.context
        )
            return
        openedCreation.current = creationProtection.context
        serverEditor.command('add', {kind: 'route'})
    }, [creationProtection, route.id, serverEditor])
    const currentItemId = useRef(item?.id)
    useEffect(() => {
        currentItemId.current = item?.id
    }, [item?.id])
    const [completion, setCompletion] = useState<{
        route: MeasureRoute
        functionId: number | null
    } | null>(null)
    const applied = useRef(completion)
    useEffect(() => {
        if (!completion || model.saving || applied.current === completion) return
        applied.current = completion
        onSaved(completion.route, completion.functionId)
    }, [completion, model.saving, onSaved])
    async function saveSelected(transition?: Extract<Blocker, {state: 'blocked'}>) {
        const continueTransition = transition && navigation.prepareTransition(transition)
        const confirmedSelection = item?.id
        const saved = await model.save()
        if (!saved) return
        const current = transition ? confirmedSelection : currentItemId.current
        const savedId = current === undefined ? null : (saved.savedItemIds[current] ?? current)
        const functionId = saved.items.some((item) => item.id === savedId) ? savedId : null
        if (continueTransition) {
            if (onSaved(saved, functionId, true)) await continueTransition()
            return
        }
        setCompletion({route: saved, functionId})
    }
    function reloadWithConfirmation() {
        setConfirmReload(true)
    }
    async function reloadConfirmed() {
        setConfirmReload(false)
        const saved = await model.reload()
        if (saved)
            setCompletion({
                route: saved,
                functionId:
                    saved.items.find((row) => row.id === item?.id)?.id ??
                    saved.items[0]?.id ??
                    null,
            })
    }
    async function applyStandardConfirmed() {
        setConfirmStandard(false)
        const result = await model.applyStandard()
        if (result) {
            serverEditor.clearGroup()
            selectFunction(null)
            setTreeRevision((value) => value + 1)
            if (result.saved) setCompletion({route: result.saved, functionId: null})
        }
    }
    async function applyOperationAndSave(mutation: EditorMutation) {
        const next = await model.mutate(mutation)
        if (!next) return false
        serverEditor.cancelForm()
        serverEditor.clearGroup()
        selectFunction(null)
        const saved = await model.saveDraft(next)
        if (!saved) return false
        setCompletion({route: saved, functionId: null})
        return true
    }
    function acceptExternalSave(saved: MeasureRoute) {
        serverEditor.cancelForm()
        serverEditor.clearGroup()
        selectFunction(null)
        setCompletion({route: saved, functionId: null})
    }
    function cancel() {
        model.cancel()
        serverEditor.cancelForm()
        serverEditor.restoreSelection(
            model.base.items.find((row) => row.id === item?.id)?.id ??
                model.base.items[0]?.id ??
                null,
        )
    }
    return {
        ...model,
        serverEditor,
        cancel,
        item,
        saveSelected,
        reloadWithConfirmation,
        confirmReload,
        setConfirmReload,
        reloadConfirmed,
        confirmStandard,
        setConfirmStandard,
        applyStandardConfirmed,
        applyOperationAndSave,
        acceptExternalSave,
        navigation,
        treeRevision,
        nameField: register('name', {
            onChange: (event) => model.rename(event.target.value as string),
        }),
    }
}
