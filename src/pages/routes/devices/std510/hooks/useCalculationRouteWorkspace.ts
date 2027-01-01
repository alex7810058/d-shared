import {useState} from 'react'

import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {CalculationRouteTarget} from '../../../model/editor-mutation'
import {readRouteTreeView, type RouteTreeView} from '../../../model/tree-view'
import type {RouteItem} from '../../../model/types'
import {analyzerRouteFamily} from '../../../utils/route-legacy-actions'
import {distinguishRouteOptions} from '../../../utils/route-selection'
import {
    existingRouteGroup,
    routeItemInGroup,
    type RouteMenuActions,
} from '../../../utils/route-tree-actions'
import {deviceTypes, unwrap} from '../../../utils/utils'
import {useCalculationFulcrumDraft} from '../../std500/hooks/useCalculationFulcrumDraft'
import {useCalculationFulcrumOptions} from '../../std500/hooks/useCalculationFulcrumOptions'
import type {useCalculationGroupClipboard} from '../../std500/hooks/useCalculationGroupClipboard'
import {useCalculationManualFunction} from '../../std500/hooks/useCalculationManualFunction'
import {useCalculationRouteLoad} from '../../std500/hooks/useCalculationRouteLoad'
import {useCalculationStandardCreate} from '../../std500/hooks/useCalculationStandardCreate'
import {useCalculationStandardReplacement} from '../../std500/hooks/useCalculationStandardReplacement'
import {useStd500CalculationEdit} from '../../std500/hooks/useStd500CalculationEdit'
import {calculationFunctionRouteName} from '../../std500/model/calculation-function'
import {previewManualCalculationItems} from '../../std500/model/calculation-manual-function'
import {
    calculationStandardDeviceLabel,
    calculationStandardFamily,
    readLegacyCalculationReplacement,
} from '../../std500/model/calculation-standard-family'
import {
    previewCalculationFulcrumItems,
    type CalculationFulcrumDraft,
} from '../../std500/utils/calculation-fulcrum-draft'
import {calculationSignalName, readCalculationSignal} from '../model/std510-calculation'
import {useStd510CalculationEditor} from './useStd510CalculationEditor'
import {useBatchStandardCalculationEdit} from './useStd510StandardCalculationEdit'

/** Связывает сценарии расчётного редактора с выбранной веткой дерева и общими действиями. */
export function useCalculationRouteWorkspace({
    page,
    uid,
    clipboard,
    removedSource,
    onLastRemoved,
    fulcrumDraft,
    setFulcrumDraft,
    savedTree,
    setSavedTree,
}: {
    page: RoutesPageModel
    uid: number
    clipboard: ReturnType<typeof useCalculationGroupClipboard>
    removedSource: number | null
    onLastRemoved: (id: number) => void
    fulcrumDraft: CalculationFulcrumDraft | null
    setFulcrumDraft: (draft: CalculationFulcrumDraft | null) => void
    savedTree?: RouteTreeView
    setSavedTree: (tree: RouteTreeView) => void
}) {
    const route = page.route
    const creation = useCalculationStandardCreate(
        page,
        uid,
        removedSource === null ||
            removedSource !== (route?.raw.measureRouteId ?? page.measurementId),
    )
    const editor = useStd510CalculationEditor(page, uid, () => creation.close())
    const batch = useBatchStandardCalculationEdit(page, onLastRemoved)
    const std500 = useStd500CalculationEdit(page, onLastRemoved, batch.standard)
    const standard = batch.standard ? batch : std500
    const dailyEdit = standard.busy || standard.dirty || editor.busy || editor.canCancel
    const [storedGroup, setStandardGroup] = useState<RouteTreeView['group']>(
        fulcrumDraft?.lastGroup ?? savedTree?.group,
    )
    const fulcrum = useCalculationFulcrumDraft({
        page,
        source: creation,
        occupied: dailyEdit || creation.busy || (creation.available && creation.confirming),
        draft: fulcrumDraft,
        setDraft: setFulcrumDraft,
        revealGroup: (group) => {
            setStandardGroup(group)
            if (page.functionId !== null) page.select('function', '')
        },
        acceptSaved: (saved) => {
            clipboard.keepOnFirstSave(saved.id)
            const view =
                page.sessionId && readRouteTreeView(page.sessionId, uid, route?.id ?? -1, true)
            setSavedTree({
                uid,
                routeId: saved.id,
                diagnostic: true,
                functionId: null,
                group: standardGroup,
                closedPoints: view?.closedPoints ?? [],
                openDirections: view?.openDirections ?? [],
            })
        },
    })
    const fulcrumEditing = fulcrum.dirty || fulcrum.picker || fulcrum.busy
    const fulcrumOptions = useCalculationFulcrumOptions(uid, fulcrum.picker)
    const {current, group, defaultSignal, message} = editor
    const fulcrumItems = previewCalculationFulcrumItems(
        current
            ? editor.items
            : (route?.items ?? []).filter(
                  (row) =>
                      (!standard.removed || row.id !== page.functionId) &&
                      !standard.removedIds.includes(row.id),
              ),
        fulcrumDraft?.plans,
        fulcrumDraft?.routeLoad?.items,
    )
    const standardGroup = existingRouteGroup(fulcrumItems, storedGroup)
    const manualDirection =
        page.functionId === null &&
        standardGroup?.kind === 'direction' &&
        (standardGroup.direction === 'Horz' ||
            standardGroup.direction === 'Vert' ||
            standardGroup.direction === 'Axial')
            ? standardGroup
            : undefined
    const directionFulcrum =
        page.functionId === null &&
        standardGroup?.kind === 'fulcrum' &&
        standardGroup.fulcrumNo < 1000 &&
        fulcrum.directionsAvailable
            ? standardGroup.fulcrumNo
            : undefined
    const manual = useCalculationManualFunction(
        page,
        manualDirection,
        dailyEdit || fulcrumEditing || creation.busy || (creation.available && creation.confirming),
    )
    const replacement = useCalculationStandardReplacement(
        page,
        dailyEdit || fulcrumEditing || manual.locked || manual.formDirty,
    )
    const standardAction = replacement.available ? replacement : creation
    const otherBusy =
        standard.busy ||
        editor.busy ||
        replacement.busy ||
        creation.busy ||
        fulcrum.busy ||
        manual.busy
    const routeLoad = useCalculationRouteLoad({
        page,
        target: fulcrum.loadTarget,
        enabled:
            fulcrum.enabled &&
            !otherBusy &&
            !fulcrum.picker &&
            !fulcrum.confirming &&
            !fulcrum.duplicate &&
            !manual.locked &&
            !manual.formDirty &&
            !(standardAction.available && standardAction.confirming),
        stageLoad: fulcrum.stageLoad,
    })
    const busy = otherBusy || routeLoad.busy
    const addLabel =
        group?.kind === 'fulcrum'
            ? 'Добавить маршрут направления'
            : group?.kind === 'direction' || editor.selected !== null
              ? 'Добавить функцию расчета'
              : 'Добавить маршрут опоры'
    const items = previewManualCalculationItems(fulcrumItems, manual.prepared)
    const removeGroup = current ? editor : standard.standard ? standard : undefined
    const clipboardAvailable = !current && fulcrum.groupPasteAvailable
    const blockedMenu =
        busy ||
        fulcrum.picker ||
        (manual.formDirty && !manual.prepared) ||
        (standardAction.available && standardAction.confirming)
    const canRemoveGroup = !!removeGroup?.canRemoveItems && !fulcrumEditing && !manual.locked
    const canPasteGroup =
        fulcrum.enabled && !fulcrum.confirming && !fulcrum.duplicate && !manual.locked
    const treeActions: RouteMenuActions<CalculationRouteTarget> | undefined =
        removeGroup || clipboardAvailable
            ? {
                  disabled: blockedMenu || (!clipboardAvailable && !canRemoveGroup),
                  clipboardKinds: canPasteGroup ? clipboard.kinds : [],
                  supports: (action, target) => {
                      if (target.kind !== 'fulcrum' && target.kind !== 'direction') return false
                      if (action === 'delete')
                          return clipboardAvailable ? canRemoveGroup : !!removeGroup
                      return (
                          clipboardAvailable &&
                          target.fulcrumNo <= 1000 &&
                          (action === 'copy' || action === 'paste')
                      )
                  },
                  command: (action, target) => {
                      if (blockedMenu || (target.kind !== 'fulcrum' && target.kind !== 'direction'))
                          return
                      if (action === 'delete' && canRemoveGroup) {
                          removeGroup?.removeItems(
                              items.filter((item) => routeItemInGroup(item, target)),
                          )
                      } else if (action === 'copy' && clipboardAvailable) {
                          const snapshots = items.map((row) => {
                              const body = batch.standard
                                  ? batch.bodyFor(row)
                                  : row.id === page.functionId
                                    ? standard.body
                                    : undefined
                              return body ? {...row, measurementConfig: {standard: body}} : row
                          })
                          clipboard.copy(target, snapshots)
                      } else if (action === 'paste' && clipboardAvailable && canPasteGroup) {
                          const configs = clipboard.configsFor(target)
                          if (configs) fulcrum.pasteGroup(target, configs)
                      }
                  },
              }
            : undefined
    const manualDraftId = manual.prepared
        ? (manual.prepared.preview.duplicateItemId ?? -1)
        : undefined
    const item = route?.items.find(({id}) => id === page.functionId)
    const treeGroup = current
        ? group
        : item && items.some(({id}) => id === item.id)
          ? undefined
          : standardGroup
    const savedSignal = item && readCalculationSignal(item)?.body
    const signal = current
        ? editor.signal
        : savedSignal?.deviceType === 'STD510' || savedSignal?.deviceType === 'STD500'
          ? savedSignal
          : undefined
    const routes = page.calculationRoutes ?? []
    const rootLabel =
        current ||
        fulcrum.available ||
        manual.available ||
        (!route &&
            page.routes.isSuccess &&
            (!routes.length || (removedSource !== null && removedSource === page.measurementId)))
            ? (page.selectedName ?? `Агрегат №${uid}`)
            : undefined
    const selectStandardGroup = (group?: RouteTreeView['group']) => {
        if (dailyEdit || busy || fulcrum.picker || manual.locked) return
        setStandardGroup(group)
        if (page.functionId !== null) page.select('function', '')
    }
    const rootSelected = page.functionId === null && !standardGroup
    const cancelFulcrum = () => {
        fulcrum.cancel()
        setStandardGroup(undefined)
    }
    function routeDeviceLabel(row: NonNullable<typeof route>) {
        const devices = deviceTypes(row).filter((name) => name !== 'Не указан')
        const family =
            calculationStandardFamily(row.raw) ??
            readLegacyCalculationReplacement(row.raw)?.family ??
            (devices.length === 1 ? analyzerRouteFamily(devices[0]) : null) ??
            page.calculationSourceFamilyFor(row)
        return family ? calculationStandardDeviceLabel(family) : devices.join(', ')
    }
    const options = distinguishRouteOptions(
        routes.map((row) => ({
            value: String(row.id),
            label: `${row.name} · ${routeDeviceLabel(row) || 'Прибор не указан'}`,
        })),
    )
    const selection =
        options.length > 1
            ? {
                  value: route ? String(route.id) : '',
                  selectedLabel: route ? undefined : 'Расчётные маршруты',
                  options,
                  select: (value: string) => page.select('route', value),
              }
            : undefined
    const device = route ? routeDeviceLabel(route) : ''
    const routeDevice = route
        ? selection
            ? null
            : device
              ? `Прибор маршрута — ${device}`
              : 'Прибор маршрута не указан'
        : undefined

    const [confirmingDirectSave, setConfirmingDirectSave] = useState(false)
    const activeSave = manual.prepared
        ? {canSave: manual.canSave, save: manual.requestSave}
        : fulcrum.dirty
          ? {canSave: fulcrum.canSave, save: fulcrum.requestSave}
          : {
                canSave:
                    !fulcrumEditing &&
                    !manual.locked &&
                    (standard.standard ? standard.canSave : editor.canSave),
                save: batch.standard ? batch.save : requestDirectSave,
            }
    const activeCancel = manual.canCancel
        ? {canCancel: true, cancel: manual.cancel}
        : fulcrum.dirty
          ? {canCancel: true, cancel: cancelFulcrum}
          : standard.standard
            ? {canCancel: standard.dirty, cancel: standard.cancel}
            : {canCancel: editor.canCancel, cancel: editor.cancel}
    const saveActions = {
        ...activeSave,
        ...activeCancel,
        canSave: !busy && activeSave.canSave,
        canCancel: !busy && activeCancel.canCancel,
        saveLabel: busy ? 'Сохранение и проверка…' : undefined,
    }

    function requestDirectSave() {
        if (saveActions.canSave) setConfirmingDirectSave(true)
    }

    function confirmSave() {
        if (batch.confirming) {
            void batch.confirmSave()
            return
        }
        setConfirmingDirectSave(false)
        if (!saveActions.canSave || !confirmingDirectSave) return
        if (current) editor.submit()
        else if (std500.standard) void std500.save()
    }

    function dismissSave() {
        if (batch.confirming) batch.dismissSave()
        else setConfirmingDirectSave(false)
    }

    function selectFunction(id: number) {
        if (fulcrumEditing || manual.locked) return
        setStandardGroup(undefined)
        if (batch.standard) batch.select(id)
        else editor.select(id)
    }

    function itemLabel(row: RouteItem) {
        if (row.id === manualDraftId && manual.prepared)
            return calculationFunctionRouteName(
                manual.prepared.preview.diagnosisConfig.standard,
                manual.family,
            )
        if (row.id < 0 && fulcrum.family) {
            const body = unwrap(row.measurementConfig)?.body
            if (body) return calculationFunctionRouteName(body, fulcrum.family)
        }
        if (batch.standard) {
            const body = batch.bodyFor(row)
            if (body) return calculationFunctionRouteName(body, standard.family)
        }
        const decoded = readCalculationSignal(row)
        return decoded ? calculationSignalName(decoded.body) : undefined
    }

    return {
        addLabel,
        batch,
        busy,
        creation,
        current,
        defaultSignal,
        directionFulcrum,
        editor,
        fulcrum,
        fulcrumEditing,
        fulcrumOptions,
        item,
        itemLabel,
        items,
        manual,
        manualDirection,
        manualDraftId,
        message,
        replacement,
        rootLabel,
        rootSelected,
        requestDirectSave,
        route,
        routeDevice,
        routeLoad,
        routes,
        saveActions,
        saveConfirmation: {
            open: batch.confirming || confirmingDirectSave,
            confirm: confirmSave,
            dismiss: dismissSave,
        },
        selectFunction,
        selectStandardGroup,
        selection,
        signal,
        standard,
        standardAction,
        std500,
        treeActions,
        treeGroup,
        discard:
            manual.locked || manual.formDirty
                ? manual.cancel
                : fulcrum.dirty
                  ? cancelFulcrum
                  : undefined,
    }
}
