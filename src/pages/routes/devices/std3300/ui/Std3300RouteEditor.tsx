import {useState, type ReactNode} from 'react'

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
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {FunctionEditor} from '../../../ui/FunctionEditor'
import {RouteNavigationGuard} from '../../../ui/RouteNavigationGuard'
import type {useStd3300EditorContext} from '../hooks/useStd3300EditorContext'
import type {useStd3300FunctionEditor} from '../hooks/useStd3300FunctionEditor'
import type {Std3300KindChange} from '../hooks/useStd3300KindChange'
import {Std3300FunctionPanel} from './Std3300FunctionPanel'
import {Std3300GroupDialog} from './Std3300GroupDialog'
import {Std3300MutationDialog} from './Std3300MutationDialog'
import {Std3300NativePanel} from './Std3300NativePanel'

/** Выбирает редактор СТД-3300 по формату открытого маршрута. */
export function Std3300RouteEditor({
    route,
    page,
    context,
    templateItem,
    native,
    formActions,
    toolbarSlot,
    onNativePendingChange,
    allowLocalEdit,
    navigationSuspended,
    addVisible,
    groupPrompt,
}: {
    route: MeasureRoute
    page: RoutesPageModel
    context: ReturnType<typeof useStd3300EditorContext>
    templateItem: RouteItem | null
    native: boolean
    formActions: HTMLDivElement | null
    toolbarSlot: HTMLDivElement | null
    onNativePendingChange: (pending: boolean) => void
    allowLocalEdit: boolean
    navigationSuspended: boolean
    addVisible: boolean
    groupPrompt?: ReactNode
}) {
    const {std3300Editor, std3300Item, std3300Reason, std3300Access, formId, kindChange} = context
    return native ? (
        <Std3300NativePanel
            route={route}
            item={std3300Item}
            page={page}
            formActions={formActions}
            toolbarSlot={toolbarSlot}
            reason={std3300Access}
            onPendingChange={onNativePendingChange}
            allowLocalEdit={allowLocalEdit}
            navigationSuspended={navigationSuspended}
            kindChange={kindChange}
        />
    ) : (
        <Std3300LegacyEditor
            editor={std3300Editor}
            templateItem={templateItem}
            item={
                std3300Editor.standardPreview &&
                !std3300Editor.standardPreview.some(({id}) => id === std3300Item?.id)
                    ? null
                    : std3300Item
            }
            formId={formId}
            page={page}
            reason={std3300Reason}
            allowLocalEdit={allowLocalEdit}
            navigationSuspended={navigationSuspended}
            kindChange={kindChange}
            addVisible={addVisible}
            groupPrompt={groupPrompt}
        />
    )
}

/** Показывает приборную форму и подтверждения команд редактирования СТД-3300 v5. */
function Std3300LegacyEditor({
    editor,
    item,
    templateItem,
    page,
    reason,
    formId,
    allowLocalEdit = false,
    navigationSuspended = false,
    kindChange,
    addVisible,
    groupPrompt,
}: {
    editor: ReturnType<typeof useStd3300FunctionEditor>
    item: RouteItem | null
    templateItem: RouteItem | null
    page: RoutesPageModel
    reason: string
    formId: string
    allowLocalEdit?: boolean
    navigationSuspended?: boolean
    kindChange?: Std3300KindChange
    addVisible: boolean
    groupPrompt?: ReactNode
}) {
    const adding = editor.mode === 'add'
    const [addContext, setAddContext] = useState<{template: RouteItem | null} | null>(null)
    if (adding !== !!addContext) setAddContext(adding ? {template: templateItem} : null)
    return (
        <ScrollArea className="min-h-0 min-w-0" aria-busy={editor.busy || kindChange?.busy}>
            <div className="space-y-3 p-4">
                {reason && <DataState tone="partial" title={reason} />}
                {editor.mode === 'add' && (
                    <p className="text-ink-muted text-sm">
                        При совпадении параметров выберите замену существующей функции или
                        добавление дубликата.
                    </p>
                )}
                {editor.recovery && !editor.busy && (
                    <DataState
                        tone="partial"
                        title="Результат записи требует проверки"
                        action={
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={editor.busy}
                                onClick={() => void editor.verify()}
                            >
                                Проверить сохранение
                            </Button>
                        }
                    >
                        Повторная запись заблокирована. Проверка не изменяет сохранённые данные.
                        {editor.recovery.routeRemovalOnEmpty &&
                            ' Результат удаления подтверждён не полностью. Обратитесь к администратору.'}
                    </DataState>
                )}
                {editor.mode === 'add' && (
                    <div hidden={!addVisible}>
                        <Std3300FunctionPanel
                            key={`add:${editor.formRevision}`}
                            formId={formId}
                            item={null}
                            templateItem={addContext?.template}
                            mode="add"
                            busy={editor.draftFieldsLocked || (!!reason && !allowLocalEdit)}
                            fulcrums={editor.fulcrums}
                            usedChannels={editor.usedChannels}
                            routeItems={editor.routeItems}
                            initialContext={editor.addContext}
                            onSubmit={(fields) => void editor.submit(fields)}
                            onDirtyChange={editor.setDirty}
                        />
                    </div>
                )}
                {!addVisible && groupPrompt}
                {!addVisible &&
                    !groupPrompt &&
                    (item && editor.mode === 'view' && !editor.canEdit && !kindChange?.available ? (
                        <FunctionEditor
                            item={item}
                            disabled
                            diagnostic={false}
                            std500={false}
                            channels={[]}
                            onChange={() => {}}
                            setFormDirty={() => {}}
                        />
                    ) : (
                        <Std3300FunctionPanel
                            key={`${item?.id ?? 'none'}:${editor.mode}:${editor.formRevision}`}
                            formId={editor.mode === 'add' ? `${formId}-view` : formId}
                            item={item}
                            templateItem={templateItem}
                            mode={
                                editor.mode === 'add'
                                    ? 'view'
                                    : editor.canEdit && (!reason || allowLocalEdit)
                                      ? 'edit'
                                      : 'view'
                            }
                            busy={editor.draftFieldsLocked || (!!reason && !allowLocalEdit)}
                            fulcrums={editor.fulcrums}
                            usedChannels={editor.usedChannels}
                            routeItems={editor.routeItems}
                            initialContext={editor.addContext}
                            onSubmit={(fields) => void editor.submit(fields)}
                            draftFields={editor.draftFields}
                            onDraftChange={editor.editFields}
                            kindChange={kindChange}
                        />
                    ))}
            </div>
            {editor.group && (
                <Std3300GroupDialog
                    group={editor.group}
                    busy={editor.busy}
                    onCancel={editor.cancelGroup}
                    onSubmit={(fulcrumNo, direction) =>
                        void editor.submitGroup(fulcrumNo, direction)
                    }
                />
            )}
            <Dialog
                open={!!editor.collision}
                onOpenChange={(open) => !open && !editor.busy && editor.cancelCollision()}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Такая функция уже существует</DialogTitle>
                        <DialogDescription>
                            Замените первую совпадающую функцию или сохраните ещё одну с этими
                            параметрами.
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
                            Добавить дубликат
                        </Button>
                        <Button
                            disabled={editor.busy}
                            onClick={() => void editor.resolveCollision('replace')}
                        >
                            Заменить
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <Std3300MutationDialog
                plan={editor.plan}
                busy={editor.busy}
                confirmationBlocked={editor.confirmationBlocked}
                cancel={editor.cancelPlan}
                confirm={() => void editor.confirm()}
            />
            {!navigationSuspended && (
                <RouteNavigationGuard
                    blocker={page.routeNavigation.blocker}
                    saving={editor.busy || !!kindChange?.busy}
                />
            )}
        </ScrollArea>
    )
}
