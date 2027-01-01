import {Plus, Trash2} from 'lucide-react'
import {useId, useLayoutEffect, useState, type ComponentType, type ReactNode} from 'react'
import {createPortal} from 'react-dom'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {RouteTreeView} from '../../../model/tree-view'
import type {MeasureRoute, RouteItem, UnitChannel} from '../../../model/types'
import {FunctionEditor} from '../../../ui/FunctionEditor'
import {RouteNavigationGuard} from '../../../ui/RouteNavigationGuard'
import {RouteSaveActions} from '../../../ui/RouteSaveActions'
import {RouteActionBar, RouteActionButton} from '../../../ui/UnavailableRouteAction'
import type {RouteGroupActions} from '../../../ui/UnavailableRouteAction'
import {analyzerRouteFamily} from '../../../utils/route-legacy-actions'
import {routeItemDirection} from '../../../utils/route-tree-actions'
import {unwrap} from '../../../utils/utils'
import {RoutePasteTargetDialog} from '../../std500/ui/RoutePasteTargetDialog'
import {isRouteFunctionGroupPaste} from '../api/route-function-editor-repository'
import {
    useManualRouteFunctionEditor,
    type ManualRouteFunctionProfile,
    type ManualRouteStatus,
    type ManualRouteAddContext,
    type ManualRouteContextRequest,
} from '../hooks/useManualRouteFunctionEditor'
const idleStatus = {dirty: false, pending: false}
const ignoreChanges = () => {}

/** Встраивает операции G3.C2 в панель функций измерительного маршрута. */
export function ManualRouteEditor<Fields extends {fulcrumNo: number}>({
    route,
    item,
    templateItem,
    selectedGroup,
    page,
    formActions,
    toolbarSlot,
    contextAdd,
    groupPrompt,
    reason,
    scopeKey,
    allowLocalEdit,
    conversionActive,
    onStatusChange,
    conversionAction,
    profile,
    Panel,
    contextRequest,
    onContextRequestConsumed,
    groupActions,
    addFulcrum,
    load,
    etalonLoad,
    channels,
}: {
    route: MeasureRoute
    item: RouteItem | null
    templateItem: RouteItem | null
    selectedGroup?: RouteTreeView['group']
    page: RoutesPageModel
    formActions: HTMLDivElement | null
    toolbarSlot: HTMLDivElement | null
    contextAdd?: ReactNode
    groupPrompt?: ReactNode
    groupActions?: RouteGroupActions
    addFulcrum?: ReactNode
    load?: ReactNode
    etalonLoad?: ReactNode
    channels: UnitChannel[]
    reason: string
    scopeKey: string
    allowLocalEdit: boolean
    conversionActive: boolean
    onStatusChange: (status: ManualRouteStatus) => void
    conversionAction?: (disabled: boolean) => ReactNode
    profile: ManualRouteFunctionProfile<Fields>
    contextRequest?: ManualRouteContextRequest
    onContextRequestConsumed?: (version: number) => void
    Panel: ComponentType<{
        formId: string
        item: RouteItem | null
        templateItem?: RouteItem | null
        mode: 'view' | 'add' | 'edit'
        busy: boolean
        fulcrums: number[]
        addIdentity?: string
        initialContext?: ManualRouteAddContext
        onSubmit: (fields: Fields) => void
        onDirtyChange?: (dirty: boolean) => void
        draftFields?: Fields
        onDraftChange: (fields: Fields, initial: Fields) => void
    }>
}) {
    const formId = useId()
    const source = item && (unwrap(item.measurementConfig)?.body ?? item.measurementConfig)
    const sourceCode = source?.legacyDeviceTypeField
    const sourceAnalyzer =
        typeof source?.deviceType === 'string' ? analyzerRouteFamily(source.deviceType) : null
    const foreign =
        item &&
        (typeof sourceCode === 'number' && sourceCode > 0
            ? sourceCode !== profile.code
            : !!sourceAnalyzer && sourceAnalyzer !== analyzerRouteFamily(profile.label))
    const editor = useManualRouteFunctionEditor(route, item, page, profile, {
        request: contextRequest,
        onConsumed: onContextRequestConsumed,
        reason,
        scopeKey,
        allowLocalEdit,
        conversionActive,
    })
    const {dirty, namePreviews} = editor
    const [addAnchor, setAddAnchor] = useState<{
        itemId: number | null
        group: RouteTreeView['group']
        template: RouteItem | null
    } | null>(null)
    if (editor.adding !== !!addAnchor)
        setAddAnchor(
            editor.adding
                ? {itemId: item?.id ?? null, group: selectedGroup, template: templateItem}
                : null,
        )
    const addVisible =
        editor.adding &&
        (item
            ? item.id === addAnchor?.itemId
            : editor.addContext
              ? selectedGroup?.kind === 'direction' &&
                selectedGroup.fulcrumNo === editor.addContext.fulcrumNo &&
                selectedGroup.direction === editor.addContext.direction
              : selectedGroup?.kind === addAnchor?.group?.kind &&
                selectedGroup?.fulcrumNo === addAnchor?.group?.fulcrumNo)
    const pending =
        dirty ||
        editor.busy ||
        editor.adding ||
        !!editor.chooseTarget ||
        !!editor.collision ||
        !!editor.recovery
    const groupCollision = editor.collision && isRouteFunctionGroupPaste(editor.collision)
    useLayoutEffect(() => {
        onStatusChange({dirty, pending, namePreviews})
    }, [dirty, pending, namePreviews, onStatusChange])
    useLayoutEffect(() => () => onStatusChange(idleStatus), [onStatusChange])
    return (
        <ScrollArea className="min-h-0 min-w-0" aria-busy={editor.busy}>
            {formActions &&
                createPortal(
                    <RouteSaveActions
                        canSave={editor.canSave && (!editor.adding || addVisible)}
                        canCancel={editor.canCancel}
                        cancel={editor.cancelEdit}
                        formId={editor.adding ? formId : undefined}
                        saveLabel={addVisible ? 'Добавить' : undefined}
                        save={editor.adding ? undefined : () => void editor.saveDraft()}
                    />,
                    formActions,
                )}
            {toolbarSlot &&
                createPortal(
                    <RouteActionBar
                        label={`Действия с функциями ${profile.label}`}
                        convert={conversionAction?.(pending)}
                        load={load}
                        etalonLoad={etalonLoad}
                        hideEdit
                        groupActions={groupActions}
                        addFulcrum={addFulcrum ?? false}
                        addFunction={
                            contextAdd ?? (
                                <RouteActionButton
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label="Добавить функцию"
                                    title="Добавить функцию"
                                    disabled={editor.blocked}
                                    onClick={() =>
                                        void editor.startAdd(
                                            item ? routeItemDirection(item) : undefined,
                                        )
                                    }
                                >
                                    <Plus />
                                </RouteActionButton>
                            )
                        }
                        remove={
                            <RouteActionButton
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Удалить функцию"
                                title="Удалить функцию"
                                disabled={editor.blocked || !item || !!foreign}
                                onClick={() => void editor.remove()}
                            >
                                <Trash2 />
                            </RouteActionButton>
                        }
                    />,
                    toolbarSlot,
                )}
            <div className="space-y-3 p-4">
                {reason && <DataState tone="partial" title={reason} />}
                {editor.recovery && !editor.busy && (
                    <DataState
                        tone="partial"
                        title="Результат записи ещё не подтверждён"
                        action={
                            <Button
                                variant="outline"
                                disabled={editor.busy || !!reason}
                                onClick={() => void editor.verify()}
                            >
                                Проверить сохранение
                            </Button>
                        }
                    />
                )}
                {editor.adding && (
                    <div hidden={!addVisible}>
                        <Panel
                            key={`add:${editor.formRevision}`}
                            formId={formId}
                            item={null}
                            templateItem={addAnchor?.template}
                            mode="add"
                            busy={editor.fieldsLocked}
                            fulcrums={editor.fulcrums}
                            addIdentity={editor.addIdentity}
                            initialContext={editor.addContext}
                            onSubmit={(fields) => void editor.submit(fields)}
                            onDirtyChange={editor.setAddDirty}
                            onDraftChange={editor.editFields}
                        />
                    </div>
                )}
                {!addVisible && groupPrompt}
                {!addVisible &&
                    !groupPrompt &&
                    (foreign ? (
                        <FunctionEditor
                            key={item.id}
                            item={item}
                            disabled
                            std500={false}
                            diagnostic={false}
                            channels={channels}
                            onChange={ignoreChanges}
                            setFormDirty={ignoreChanges}
                        />
                    ) : (
                        <Panel
                            key={`${item?.id ?? 'none'}:${editor.adding}:${editor.formRevision}`}
                            formId={editor.adding ? `${formId}-view` : formId}
                            item={item}
                            templateItem={templateItem}
                            mode={
                                editor.adding
                                    ? 'view'
                                    : item && (!reason || allowLocalEdit)
                                      ? 'edit'
                                      : 'view'
                            }
                            busy={editor.fieldsLocked}
                            fulcrums={editor.fulcrums}
                            addIdentity={editor.addIdentity}
                            initialContext={editor.addContext}
                            draftFields={editor.draftFields}
                            onSubmit={(fields) => void editor.submit(fields)}
                            onDraftChange={editor.editFields}
                        />
                    ))}
            </div>
            {editor.chooseTarget && (
                <RoutePasteTargetDialog
                    editor={{
                        chooseTarget: true,
                        busy: editor.busy,
                        clipboardKind: editor.chooseTarget,
                        setChooseTarget: (open) => {
                            if (!open) editor.cancelTarget()
                        },
                        pasteToTarget: editor.pasteToTarget,
                    }}
                />
            )}
            <Dialog
                open={!!editor.collision}
                onOpenChange={(open) => !open && !editor.busy && editor.cancelCollision()}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {groupCollision
                                ? 'В группе уже есть функции'
                                : 'Такая функция уже есть'}
                        </DialogTitle>
                        <DialogDescription>
                            {groupCollision
                                ? 'Замените группу целиком или добавьте скопированные функции к существующим.'
                                : 'Замените совпавшую функцию или разрешите добавление ещё одной.'}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={editor.busy}
                            onClick={editor.cancelCollision}
                        >
                            Отмена
                        </Button>
                        <Button
                            variant="outline"
                            disabled={editor.busy}
                            onClick={() => void editor.resolveCollision('allow-duplicate')}
                        >
                            {groupCollision ? 'Добавить к существующим' : 'Разрешить дубль'}
                        </Button>
                        <Button
                            disabled={editor.busy}
                            onClick={() => void editor.resolveCollision('replace')}
                        >
                            {groupCollision ? 'Заменить группу' : 'Заменить функцию'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {!conversionActive && (
                <RouteNavigationGuard blocker={page.routeNavigation.blocker} saving={editor.busy} />
            )}
        </ScrollArea>
    )
}
