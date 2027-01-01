import {Plus, Trash2} from 'lucide-react'
import type {ReactNode} from 'react'
import {toast} from 'sonner'

import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {
    RouteActionBar,
    RouteActionButton,
    type RouteGroupActions,
} from '../../../ui/UnavailableRouteAction'
import type {useStd3300EditorContext} from '../hooks/useStd3300EditorContext'
import {Std3300DeviceCorrectionDialog} from './Std3300DeviceCorrectionDialog'
import {Std3300WorkingBaseDialog} from './Std3300WorkingBaseDialog'

/** Размещает действия над опорами и выбранной функцией рядом с деревом маршрута. */
export function Std3300RouteToolbar({
    route,
    page,
    context,
    selectedStd3300,
    conversionAction,
    contextAdd,
    groupActions,
    etalonLoad,
}: {
    route: MeasureRoute
    page: RoutesPageModel
    context: ReturnType<typeof useStd3300EditorContext>
    selectedStd3300: boolean
    conversionAction: (blocked: boolean) => ReactNode
    contextAdd?: ReactNode
    groupActions?: RouteGroupActions
    etalonLoad?: ReactNode
}) {
    const {
        std3300Editor: editor,
        std3300Item: item,
        std3300Kind,
        std3300Access,
        std3300Reason,
        kindChange,
        pendingChanges,
        correctionDisabled,
        pasteActive,
        workingBaseActive,
        correctionActive,
        setWorkingBaseActive,
        setCorrectionActive,
    } = context
    const onUnavailableAdd =
        !std3300Access && !route.items.length && !!std3300Reason
            ? () =>
                  toast.warning('Добавление опоры в пустой маршрут СТД-3300 пока недоступно.', {
                      description: 'Перед добавлением опор нужно сохранить настройки маршрута.',
                  })
            : undefined
    return (
        <RouteActionBar
            label="Действия с функциями СТД-3300"
            hideEdit
            addFulcrum={
                <RouteActionButton
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Добавить опору"
                    title="Добавить опору"
                    disabled={onUnavailableAdd ? editor.busy : editor.blocked || !std3300Kind}
                    onClick={() => (onUnavailableAdd ? onUnavailableAdd() : void editor.startAdd())}
                >
                    <Plus />
                </RouteActionButton>
            }
            addFunction={contextAdd}
            groupActions={groupActions}
            remove={
                <RouteActionButton
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Удалить функцию"
                    title="Удалить функцию"
                    disabled={editor.blocked || !item}
                    onClick={() => item && void editor.remove({kind: 'item', itemId: item.id})}
                >
                    <Trash2 />
                </RouteActionButton>
            }
            load={
                <Std3300WorkingBaseDialog
                    route={route}
                    page={page}
                    disabled={
                        !!std3300Reason ||
                        kindChange.active ||
                        pendingChanges ||
                        editor.mode !== 'view' ||
                        pasteActive ||
                        correctionActive
                    }
                    onActiveChange={setWorkingBaseActive}
                />
            }
            etalonLoad={etalonLoad}
            convert={
                selectedStd3300 ? (
                    <Std3300DeviceCorrectionDialog
                        route={route}
                        page={page}
                        disabled={correctionDisabled}
                        onActiveChange={setCorrectionActive}
                    />
                ) : (
                    (conversionAction(
                        pendingChanges || pasteActive || workingBaseActive || correctionActive,
                    ) ?? false)
                )
            }
        />
    )
}
