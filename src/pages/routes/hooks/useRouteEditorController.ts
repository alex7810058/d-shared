import {useMemo, useState} from 'react'
import {toast} from 'sonner'

import {useManualGroupClipboard} from '../devices/manual/hooks/useManualGroupClipboard'
import type {ManualRouteStatus} from '../devices/manual/hooks/useManualRouteFunctionEditor'
import {useManualTreeRequest} from '../devices/manual/hooks/useManualTreeRequest'
import {canPasteManualGroup} from '../devices/manual/utils/manual-group-paste'
import {useStd3300EditorContext} from '../devices/std3300/hooks/useStd3300EditorContext'
import {manualRouteDevices} from '../model/creation'
import {readRouteTreeView, rememberRouteTreeView} from '../model/tree-view'
import type {MeasureRoute} from '../model/types'
import {analyzerRouteFamily, routeEditorDeviceState} from '../utils/route-legacy-actions'
import {getRouteTreeActions} from '../utils/route-tree-actions'
import {fingerprint} from '../utils/utils'
import {useFullRouteDelete} from './useFullRouteDelete'
import {useRouteAnalyzerContext} from './useRouteAnalyzerContext'
import {useRouteConversionPending} from './useRouteConversion'
import {useRouteEditor} from './useRouteEditor'
import type {RoutesPageModel} from './useRoutes'

/** Связывает состояние редакторов маршрута и ограничения конкурирующих операций. */
export function useRouteEditorController({
    route,
    page,
    functionId,
    onFirstFunctionOpened,
    selectFunction,
}: {
    route: MeasureRoute
    page: RoutesPageModel
    functionId: number | null
    onFirstFunctionOpened?: () => void
    selectFunction: (id: number | null) => void
}) {
    const {contextRequest, onContextRequestConsumed, requestManualAction} =
        useManualTreeRequest(onFirstFunctionOpened)
    const [conversionRevision, setConversionRevision] = useState(0)
    const [conversionActive, setConversionActive] = useState(false)
    const [nativePending, setNativePending] = useState(false)
    const [manualStatus, setManualStatus] = useState<ManualRouteStatus>({
        dirty: false,
        pending: false,
    })
    const {analyzer, manualSession, manualScopeKey, analyzerType, deviceState} =
        useRouteAnalyzerContext(route, page)
    const {
        family,
        selectedStd3300,
        conversionTarget: requestedConversionTarget,
        conversionNeeded,
        mismatch,
        undefinedSource,
        std3300,
        std3300Native,
        savedAnalyzerLabels,
    } = deviceState
    const registered = page.registeredAnalyzer
    const registeredFamily = analyzerRouteFamily(
        registered?.family ?? registered?.deviceType ?? registered?.model,
    )
    const selectedFamily = analyzerRouteFamily(
        analyzer?.family ?? analyzer?.deviceType ?? analyzer?.model,
    )
    const conversionTarget =
        registered?.id === analyzer?.id && registeredFamily === selectedFamily
            ? requestedConversionTarget
            : null
    const analyzerScopeKey = fingerprint([manualScopeKey, manualSession.revision])
    const analyzerScope = useMemo(() => Symbol(analyzerScopeKey), [analyzerScopeKey])
    function openingScopeFor(current: MeasureRoute, state: typeof deviceState) {
        return fingerprint({
            analyzerId: analyzer?.id,
            analyzerType,
            analyzerModel: analyzer?.model,
            session: manualSession.revision,
            target: current.raw.targetDeviceTypeCode,
            snapshot: !!current.raw.deviceSnapshot,
            undefinedSource: state.undefinedSource,
            savedAnalyzers: [...state.savedAnalyzerLabels].sort(),
        })
    }
    const openingScope = openingScopeFor(route, deviceState)
    const [openedCopy, setOpenedCopy] = useState<{
        analyzerScope: symbol
        routeScope: string
        conversionRevision: number
    } | null>(null)
    const sameOpenedCopy =
        openedCopy?.analyzerScope === analyzerScope && openedCopy.routeScope === openingScope
    function acceptWorkingBase(saved: MeasureRoute) {
        setOpenedCopy({
            analyzerScope,
            routeScope: openingScopeFor(saved, routeEditorDeviceState(saved, analyzerType)),
            conversionRevision,
        })
    }
    const [opening, setOpening] = useState({scope: openingScope, confirmed: false})
    if (opening.scope !== openingScope) setOpening({scope: openingScope, confirmed: false})
    const editingMismatch =
        mismatch && !sameOpenedCopy && (opening.scope !== openingScope || !opening.confirmed)
    function openForEditing() {
        if (mismatch && !page.unavailable)
            setOpening((current) => (current === opening ? {...current, confirmed: true} : current))
    }
    const conversionPending = useRouteConversionPending(route)
    const conversionOwnsNavigation = conversionActive || conversionPending
    const savedMeasureRoute = route.id > 0
    const fullDelete = useFullRouteDelete(route, page, savedMeasureRoute && !page.unavailable)
    const operationOwnsNavigation = conversionOwnsNavigation || fullDelete.active
    const operationReason = page.unavailable
        ? 'Маршрут больше недоступен.'
        : conversionPending
          ? 'Сначала проверьте результат пересчёта маршрута.'
          : fullDelete.active
            ? 'Завершите удаление маршрута или проверьте его результат.'
            : ''
    const [formActions, setFormActions] = useState<HTMLDivElement | null>(null)
    const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null)
    const std3300Context = useStd3300EditorContext({
        route,
        page,
        functionId,
        deviceState: {
            ...deviceState,
            mismatch: editingMismatch,
            selectedStd3300: conversionTarget === 18,
        },
        operationReason,
        operationOwnsNavigation,
        conversionPending,
        nativePending,
    })
    const dedicatedEditor = !!family || std3300
    const model = useRouteEditor(
        route,
        functionId,
        selectFunction,
        std3300Context.mainRoute,
        editingMismatch,
        page.routeNavigation,
        page.acceptSaved,
        !dedicatedEditor && !operationOwnsNavigation,
        route.id < 0 ? page.manualCreationProtection : undefined,
        operationReason,
        page.restoredTree?.group,
    )
    const editorBlocksRouteOperations =
        model.dirty || model.formDirty || model.saving || model.mutating || model.applyingStandard
    const wholeDeleteBlocked =
        page.unavailable ||
        operationOwnsNavigation ||
        manualStatus.pending ||
        std3300Context.blocksRouteOperations ||
        editorBlocksRouteOperations ||
        model.uncertain ||
        !!model.serverEditor.replacement ||
        !!model.serverEditor.collision
    const wholeRouteDelete = savedMeasureRoute
        ? {
              disabled: wholeDeleteBlocked,
              run: () => !wholeDeleteBlocked && void fullDelete.preview(),
          }
        : undefined
    const std500Kind = model.capabilities?.routeKinds?.find(
        (entry) => entry.routeTypeId === route.routeTypeId,
    )?.kind
    function removeStd500Function(itemId: number) {
        if (
            savedMeasureRoute &&
            !editingMismatch &&
            (std500Kind === 'SPECIAL' || std500Kind === 'RMS') &&
            model.draft.items.length === 1 &&
            model.draft.items[0]?.id === itemId
        ) {
            if (wholeDeleteBlocked || route.items.length !== 1 || route.items[0]?.id !== itemId) {
                toast.warning(
                    'Завершите или отмените правки маршрута перед удалением последней функции.',
                )
                return
            }
            void fullDelete.preview(itemId)
            return
        }
        model.serverEditor.command('delete', {kind: 'item', itemId})
    }
    function selectManualRoot() {
        const session = page.sessionId
        const view = session && readRouteTreeView(session, route.uid, route.id, false)
        if (session && view)
            rememberRouteTreeView(session, {...view, group: undefined, functionId: null})
        model.serverEditor.clearGroup()
        selectFunction(null)
    }
    const item = model.item
    const device = family && manualRouteDevices[family]
    const manualClipboard = useManualGroupClipboard(route.uid, device ? device.code : null)
    const manualReason =
        operationReason ||
        (editingMismatch
            ? 'Выбран другой анализатор. Изменения нельзя сохранить.'
            : device && route.raw.targetDeviceTypeCode !== device.code
              ? `Для продолжения нужно изменить тип сохранённого маршрута на ${device.label}.`
              : '')
    const availableTreeActions = editingMismatch
        ? undefined
        : (std3300Context.treeActions ??
          getRouteTreeActions({
              family,
              manualReason,
              manualPending: manualStatus.pending,
              conversionActive,
              requestManualAction,
              manualClipboardKinds:
                  device && canPasteManualGroup(route.items, device.code)
                      ? manualClipboard.kinds
                      : [],
              model,
              removeStd500Function,
          }))
    const treeActions =
        availableTreeActions && (family || std3300Context.treeActions)
            ? {
                  ...availableTreeActions,
                  command: (
                      ...[action, target]: Parameters<typeof availableTreeActions.command>
                  ) => {
                      if (
                          !availableTreeActions.disabled &&
                          action === 'add' &&
                          target.kind === 'direction'
                      )
                          model.serverEditor.selectGroup(target)
                      availableTreeActions.command(action, target)
                  },
              }
            : availableTreeActions
    const hasUnsavedChanges =
        std3300Context.kindChange.active ||
        (std3300 && !std3300Native
            ? std3300Context.std3300Editor.hasDraft
            : family
              ? manualStatus.dirty
              : model.dirty || model.formDirty)
    const conversionBlocked =
        fullDelete.active ||
        manualStatus.pending ||
        editorBlocksRouteOperations ||
        std3300Context.blocksRouteOperations
    return {
        manualReason,
        treeActions,
        contextRequest,
        onContextRequestConsumed,
        conversionRevision,
        setConversionRevision,
        setConversionActive,
        setNativePending,
        manualNamePreviews: manualStatus.namePreviews,
        manualStatus,
        setManualStatus,
        analyzer,
        analyzerType,
        manualSession,
        manualScopeKey,
        family,
        selectedStd3300,
        conversionTarget,
        conversionNeeded,
        editingMismatch,
        openingScope,
        acceptWorkingBase,
        openedWorkingBase: sameOpenedCopy && openedCopy.conversionRevision === conversionRevision,
        openForEditing,
        undefinedSource,
        std3300,
        std3300Native,
        savedAnalyzerLabels,
        fullDelete,
        operationOwnsNavigation,
        operationReason,
        std3300Context,
        hasUnsavedChanges,
        conversionBlocked,
        formActions,
        setFormActions,
        toolbarSlot,
        setToolbarSlot,
        dedicatedEditor,
        model,
        wholeRouteDelete,
        removeStd500Function,
        selectManualRoot,
        item,
    }
}
