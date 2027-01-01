import type {ManualTreeCommand} from '../devices/manual/hooks/useManualRouteFunctionEditor'
import type {useRouteEditor} from '../hooks/useRouteEditor'
import type {CalculationRouteTarget, EditorTarget} from '../model/editor-mutation'
import type {RouteItem} from '../model/types'
import type {routeEditorDeviceState} from './route-legacy-actions'
import {unwrap} from './utils'

export type RouteTreeCommand = 'add' | 'delete' | 'copy' | 'paste'
export type RouteGroup = Extract<EditorTarget, {kind: 'fulcrum' | 'direction'}>
export type CalculationRouteGroup = Extract<CalculationRouteTarget, {kind: 'fulcrum' | 'direction'}>

/** Возвращает сохранённую ветку, допустимую в редакторе измерений. */
export function measurementRouteGroup(
    group: CalculationRouteGroup | undefined,
): RouteGroup | undefined {
    if (group?.kind === 'fulcrum') return group
    const direction = group?.direction
    if (group && (direction === 'Horz' || direction === 'Vert' || direction === 'Axial'))
        return {...group, direction}
}

export interface RouteMenuActions<Target extends CalculationRouteTarget = EditorTarget> {
    disabled: boolean
    command: (action: RouteTreeCommand, target: Target) => void
    supports?: (action: RouteTreeCommand, target: Target) => boolean
    clipboardKind?: RouteGroup['kind']
    clipboardKinds?: RouteGroup['kind'][]
    pasteFromRoot?: (kind: RouteGroup['kind']) => void
    hideRootClear?: boolean
}

/** Проверяет, есть ли в буфере ветка нужного уровня и разрешено ли редактирование. */
export function canPasteRouteGroup(
    actions: Pick<RouteMenuActions, 'disabled' | 'clipboardKind' | 'clipboardKinds'>,
    kind: RouteGroup['kind'],
) {
    return (
        !actions.disabled &&
        (actions.clipboardKinds?.includes(kind) ?? actions.clipboardKind === kind)
    )
}

/** Оставляет выбранную ветку, если она всё ещё присутствует в черновике. */
export function existingRouteGroup<Group extends CalculationRouteGroup>(
    items: RouteItem[],
    group: Group | undefined,
) {
    if (!group) return undefined
    return items.some((item) => routeItemInGroup(item, group)) ? group : undefined
}

/** Проверяет принадлежность функции выбранной опоре или направлению этой опоры. */
export function routeItemInGroup(item: RouteItem, group: CalculationRouteGroup) {
    const target = routeItemAddress(item)
    return (
        target?.fulcrumNo === group.fulcrumNo &&
        (group.kind === 'fulcrum' || target.direction === group.direction)
    )
}

function routeItemAddress(item: RouteItem | undefined) {
    if (!item) return undefined
    const {measurementConfig} = item
    const {fulcrumNo, direction} = unwrap(measurementConfig)?.body ?? measurementConfig
    if (typeof fulcrumNo === 'number' && Number.isSafeInteger(fulcrumNo) && fulcrumNo > 0)
        return {fulcrumNo, direction}
}

/** Возвращает адрес опоры, если его можно использовать в командах дерева. */
export function routeItemFulcrum(item: RouteItem | undefined) {
    const address = routeItemAddress(item)
    if (address) return {kind: 'fulcrum', fulcrumNo: address.fulcrumNo} satisfies RouteGroup
}

/** Для выбранной функции возвращает её родительское направление. */
export function routeItemDirection(item: RouteItem | undefined) {
    const address = routeItemAddress(item)
    if (!address) return undefined
    const {fulcrumNo, direction} = address
    if (direction === 'Vert' || direction === 'Horz' || direction === 'Axial')
        return {kind: 'direction', fulcrumNo, direction} satisfies RouteGroup
}

/** Учитывает дополнительные направления, допустимые в сохранённых расчётных функциях. */
export function calculationItemDirection(item: RouteItem | undefined) {
    const address = routeItemAddress(item)
    if (!address) return undefined
    const {fulcrumNo, direction} = address
    if (direction === 'Bend' || direction === 'Tacho' || direction === 'Value')
        return {kind: 'direction', fulcrumNo, direction} satisfies CalculationRouteGroup
    return routeItemDirection(item)
}

/** Формирует действия дерева с учётом устройства и активных операций. */
export function getRouteTreeActions({
    family,
    manualReason,
    manualPending,
    conversionActive,
    requestManualAction,
    manualClipboardKinds,
    model,
    removeStd500Function,
}: {
    family: ReturnType<typeof routeEditorDeviceState>['family']
    manualReason: string
    manualPending: boolean
    conversionActive: boolean
    requestManualAction: (command: ManualTreeCommand) => void
    manualClipboardKinds?: RouteGroup['kind'][]
    model: ReturnType<typeof useRouteEditor>
    removeStd500Function: (itemId: number) => void
}): RouteMenuActions | undefined {
    return family
        ? {
              disabled: !!manualReason || manualPending || conversionActive,
              clipboardKinds: manualClipboardKinds,
              pasteFromRoot: (kind) => {
                  if (manualClipboardKinds?.includes(kind))
                      requestManualAction({action: 'choose-paste-target', kind})
              },
              supports: (action, target) =>
                  (action === 'add' && target.kind === 'direction') ||
                  ((action === 'copy' || action === 'paste' || action === 'delete') &&
                      (target.kind === 'direction' || target.kind === 'fulcrum')),
              command: (action, target) => {
                  if (action === 'add' && target.kind === 'direction')
                      requestManualAction({action, target})
                  else if (
                      (action === 'delete' || action === 'copy' || action === 'paste') &&
                      (target.kind === 'direction' || target.kind === 'fulcrum')
                  )
                      requestManualAction({action, target})
              },
          }
        : model.std500
          ? {
                ...model.serverEditor,
                command: (action, target) => {
                    if (action === 'delete' && target.kind === 'item')
                        removeStd500Function(target.itemId)
                    else model.serverEditor.command(action, target)
                },
            }
          : undefined
}
