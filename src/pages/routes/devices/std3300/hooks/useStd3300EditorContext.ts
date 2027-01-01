import {useId, useState} from 'react'

import type {RoutesPageModel} from '../../../hooks/useRoutes'
import {std3300RouteDeviceCode} from '../../../model/creation'
import {normalizeRouteFunctionDisplayName} from '../../../model/route-function-display-name'
import type {MeasureRoute} from '../../../model/types'
import {creationTemplate} from '../../../utils/creation-template'
import type {routeEditorDeviceState} from '../../../utils/route-legacy-actions'
import type {RouteMenuActions} from '../../../utils/route-tree-actions'
import {std3300RouteName, unwrap} from '../../../utils/utils'
import {useStd3300Clipboard} from './useStd3300Clipboard'
import {useStd3300FunctionEditor} from './useStd3300FunctionEditor'
import {useStd3300KindChange} from './useStd3300KindChange'

/** Связывает редактор СТД-3300 с операциями смены типа, вставки и коррекции. */
export function useStd3300EditorContext({
    route,
    page,
    functionId,
    deviceState,
    operationReason,
    operationOwnsNavigation,
    conversionPending,
    nativePending,
}: {
    route: MeasureRoute
    page: RoutesPageModel
    functionId: number | null
    deviceState: Pick<
        ReturnType<typeof routeEditorDeviceState>,
        'mismatch' | 'std3300' | 'std3300Native' | 'std3300Configured' | 'selectedStd3300'
    >
    operationReason: string
    operationOwnsNavigation: boolean
    conversionPending: boolean
    nativePending: boolean
}) {
    const {mismatch, std3300, std3300Native, std3300Configured} = deviceState
    const std3300Kind = creationTemplate(
        page.types.data?.find((type) => type.id === route.routeTypeId)?.name ?? '',
    )
    const formId = useId()
    const mainRoute = std3300Kind === 'standard'
    const std3300Access = page.unavailable
        ? 'Маршрут больше недоступен.'
        : operationReason ||
          (mismatch ? 'Выбран другой анализатор. Изменения нельзя сохранить.' : '')
    const std3300Reason =
        std3300Access ||
        (std3300Configured
            ? ''
            : !route.items.length
              ? 'Маршрут СТД-3300 пуст. Для ручной правки нужны настройки маршрута.'
              : 'Не удалось получить настройки маршрута СТД-3300. Редактирование недоступно.')
    const std3300Item = route.items.find(({id}) => id === functionId) ?? null
    const [pasteActive, setPasteActive] = useState(false)
    const [workingBaseActive, setWorkingBaseActive] = useState(false)
    const [correctionActive, setCorrectionActive] = useState(false)
    const otherOperation =
        pasteActive || workingBaseActive || correctionActive || operationOwnsNavigation
    const kindChange = useStd3300KindChange(
        route,
        std3300Item,
        page,
        std3300 && !std3300Access && route.raw.targetDeviceTypeCode === std3300RouteDeviceCode,
    )
    const std3300Editor = useStd3300FunctionEditor(
        route,
        std3300Item,
        page,
        std3300Kind,
        std3300 && !std3300Native,
        std3300Reason,
        otherOperation || kindChange.active,
        mismatch && !operationReason && !page.unavailable,
        !std3300Access &&
            route.id > 0 &&
            (deviceState.selectedStd3300 ||
                (std3300 &&
                    !std3300Native &&
                    route.raw.targetDeviceTypeCode === std3300RouteDeviceCode)),
    )
    const clipboard = useStd3300Clipboard({
        route,
        page,
        reason: std3300Reason,
        enabled: std3300 && !std3300Native,
        externalBlocked:
            kindChange.active ||
            workingBaseActive ||
            correctionActive ||
            std3300Editor.busy ||
            !!std3300Editor.recovery ||
            std3300Editor.mode !== 'view' ||
            !!std3300Editor.plan,
        onActiveChange: setPasteActive,
    })
    const kindChangeActions = {
        ...kindChange,
        blocked:
            !kindChange.active &&
            (otherOperation ||
                nativePending ||
                std3300Editor.draftFieldsLocked ||
                !!std3300Editor.collision ||
                std3300Editor.mode !== 'view'),
        save: () => kindChange.save(std3300Editor.acceptKindChange),
    }
    const legacy = std3300 && !std3300Native
    const adding = std3300Editor.mode === 'add'
    const draftActions = kindChange.active
        ? kindChangeActions
        : legacy
          ? {
                canSave: adding
                    ? !std3300Reason && !std3300Editor.draftFieldsLocked
                    : !std3300Editor.draftSaveBlocked,
                canCancel: adding
                    ? !std3300Editor.draftFieldsLocked
                    : std3300Editor.hasDraft && !std3300Editor.busy && !std3300Editor.recovery,
                formId: adding ? formId : undefined,
                save: std3300Editor.saveDraft,
                cancel: adding ? std3300Editor.cancelEdit : std3300Editor.discardDraft,
            }
          : undefined
    const pendingChanges =
        std3300Editor.hasDraft ||
        std3300Editor.busy ||
        !!std3300Editor.recovery ||
        !!std3300Editor.plan ||
        std3300Editor.confirmStandard
    const correctionDisabled =
        !legacy ||
        !deviceState.selectedStd3300 ||
        page.unavailable ||
        conversionPending ||
        kindChange.active ||
        pendingChanges ||
        std3300Editor.mode !== 'view' ||
        route.items.every(({measurementConfig}) => {
            const body = unwrap(measurementConfig)?.body ?? measurementConfig
            return body.deviceType === 'STD3300'
        }) ||
        !!route.raw.deviceSnapshot ||
        pasteActive ||
        workingBaseActive
    const blocksRouteOperations =
        nativePending ||
        kindChange.active ||
        pasteActive ||
        workingBaseActive ||
        correctionActive ||
        pendingChanges ||
        std3300Editor.mode !== 'view'
    const treeActions: RouteMenuActions | undefined = legacy
        ? {
              disabled: std3300Editor.blocked,
              clipboardKind: clipboard.clipboardKind,
              hideRootClear: true,
              command: (action, target) => {
                  if (action === 'copy' || action === 'paste') clipboard.command(action, target)
                  else if (action === 'delete' && target.kind !== 'route')
                      void std3300Editor.remove(target)
                  else if (action === 'add') void std3300Editor.startAdd(target)
              },
          }
        : undefined

    const typeName = kindChange.fields
        ? (normalizeRouteFunctionDisplayName(kindChange.fields.customRouteName) ??
          std3300RouteName(kindChange.fields))
        : normalizeRouteFunctionDisplayName(kindChange.pendingRouteName)
    const namePreview =
        kindChange.target && typeName ? ([kindChange.target.itemId, typeName] as const) : undefined
    return {
        std3300Kind,
        namePreview,
        mainRoute,
        std3300Access,
        std3300Reason,
        std3300Item,
        formId,
        pasteActive,
        workingBaseActive,
        setWorkingBaseActive,
        correctionActive,
        setCorrectionActive,
        std3300Editor,
        kindChange: kindChangeActions,
        clipboard,
        draftActions,
        pendingChanges,
        correctionDisabled,
        blocksRouteOperations,
        treeActions,
    }
}
