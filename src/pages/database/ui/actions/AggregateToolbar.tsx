import {useIsMutating} from '@tanstack/react-query'
import {FolderPlus, Plus, Trash2} from 'lucide-react'
import {useState} from 'react'

import {defaultHierarchy, useHierarchyNames} from '@/entities/application-settings'
import {keepMachineDialogOpen} from '@/entities/machine-properties'
import {StandardToolbar, useEquipmentSelection} from '@/features/equipment-tree'
import {queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {useAggregateEditorActivity} from '../../model/editor-activity'
import {AggregateCreateForm} from './AggregateCreateForm'
import {AggregateDeleteDialog} from './AggregateDeleteDialog'
import {PlacementCreate} from './PlacementCreate'
import {PlacementDeleteDialog} from './PlacementDeleteDialog'

export function AggregateToolbar() {
    const {selected, selectedPath, tab, select} = useEquipmentSelection()
    const {plant, house, unit} = useHierarchyNames()
    const creating = useIsMutating({mutationKey: queryKeys.database.createAggregate}) > 0
    const activity = useAggregateEditorActivity()
    const [creatingId, setCreatingId] = useState<number | null>(null)
    const [deletingId, setDeletingId] = useState<number | null>(null)
    const [deletingGroup, setDeletingGroup] = useState<{id: number; name: string} | null>(null)
    const onCreated = activity.protected ? undefined : (key: string) => select?.(key, true)
    const [groupParent, setGroupParent] = useState<number | null | undefined>(undefined)
    if (tab === 'standards')
        return (
            <StandardToolbar
                onCreate={onCreated}
                selected={selected}
                protectedDraft={activity.protected}
            />
        )
    const id = selected?.kind === 'unit' && tab === 'aggregates' ? Number(selected.sourceId) : NaN
    const valid = Number.isSafeInteger(id) && id > 0
    const placementId =
        tab === 'aggregates'
            ? Number(
                  selected?.kind === 'placement'
                      ? selected.sourceId
                      : selected?.parentId?.replace(/^placement:/, ''),
              )
            : NaN
    const canCreate = Number.isSafeInteger(placementId) && placementId > 0
    const topLevel = selectedPath?.length === (selected?.kind === 'unit' ? 2 : 1)
    const group = plant.trim() && plant !== defaultHierarchy.plant ? plant : null
    const subgroup = topLevel && house.trim() && house !== defaultHierarchy.house ? house : null
    const aggregate = unit.trim() && unit !== defaultHierarchy.unit ? unit : null
    const createGroup = group ? `Создать «${group}»` : 'Создать группу'
    const createSubgroup = subgroup ? `Создать «${subgroup}»` : 'Создать подгруппу'
    const createUnit = aggregate ? `Создать «${aggregate}»` : 'Создать агрегат'
    const deleteUnit = aggregate ? `Удалить «${aggregate}»` : 'Удалить агрегат'
    const selectedGroup = selected?.kind === 'placement' && canCreate ? selected : null
    const removeLabel = selectedGroup ? 'Удалить группу' : deleteUnit
    return (
        <>
            <div aria-label="Действия с агрегатами" className="flex gap-1 px-1 pt-1">
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label={createGroup}
                    title={createGroup}
                    disabled={tab !== 'aggregates'}
                    onClick={() => setGroupParent(null)}
                >
                    <FolderPlus />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label={createSubgroup}
                    title={createSubgroup}
                    disabled={!canCreate}
                    onClick={() => setGroupParent(placementId)}
                >
                    <FolderPlus />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    disabled={!canCreate || creating}
                    title={canCreate ? createUnit : 'Выберите место размещения'}
                    aria-label={createUnit}
                    onClick={() => setCreatingId(placementId)}
                >
                    <Plus />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    disabled={(!selectedGroup && !valid) || activity.protected}
                    aria-label={removeLabel}
                    title={
                        activity.protected
                            ? 'Сначала сохраните или отмените изменения агрегата'
                            : removeLabel
                    }
                    onClick={() =>
                        selectedGroup
                            ? setDeletingGroup({id: placementId, name: selectedGroup.name})
                            : setDeletingId(id)
                    }
                >
                    <Trash2 />
                </Button>
            </div>
            <Dialog
                open={groupParent !== undefined}
                onOpenChange={(open) => {
                    if (!open) setGroupParent(undefined)
                }}
            >
                <DialogContent>
                    <DialogTitle>
                        {groupParent === null
                            ? group
                                ? createGroup
                                : 'Создание группы'
                            : subgroup
                              ? createSubgroup
                              : 'Создание подгруппы'}
                    </DialogTitle>
                    <DialogDescription>
                        {groupParent === null
                            ? 'Группа появится на верхнем уровне дерева.'
                            : 'Подгруппа будет создана в выбранной группе.'}
                    </DialogDescription>
                    {groupParent !== undefined && (
                        <PlacementCreate
                            parent={groupParent}
                            onCreated={onCreated}
                            close={() => setGroupParent(undefined)}
                        />
                    )}
                </DialogContent>
            </Dialog>
            <Dialog
                open={creatingId !== null}
                onOpenChange={(open) => {
                    if (!open && !creating) setCreatingId(null)
                }}
            >
                <DialogContent
                    onEscapeKeyDown={keepMachineDialogOpen}
                    showCloseButton={!creating}
                    className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
                >
                    <DialogTitle className="m-0">
                        {aggregate ? createUnit : 'Свойства агрегата'}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        Агрегат будет добавлен в выбранное место размещения.
                    </DialogDescription>
                    <ScrollArea
                        orientation="vertical"
                        className="min-h-0"
                        viewportClassName="max-h-[calc(100svh-6rem)]"
                        contentClassName="grid gap-4 p-6"
                    >
                        {creatingId !== null && (
                            <AggregateCreateForm
                                placementId={creatingId}
                                afterUnitId={valid ? id : null}
                                onCreated={(key) => onCreated?.('unit:' + key)}
                                close={() => setCreatingId(null)}
                            />
                        )}
                    </ScrollArea>
                </DialogContent>
            </Dialog>
            {deletingGroup && (
                <PlacementDeleteDialog group={deletingGroup} close={() => setDeletingGroup(null)} />
            )}
            {deletingId !== null && (
                <AggregateDeleteDialog id={deletingId} close={() => setDeletingId(null)} />
            )}
        </>
    )
}
