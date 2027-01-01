import {Pencil, Plus} from 'lucide-react'

import type {CatalogItem} from '@/entities/catalog'
import {CatalogSearchInput} from '@/features/catalog-tree'
import {DeleteRepairWork, RepairWorkForm} from '@/features/repair-work-editor'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogTitle} from '@/shared/ui/dialog'
import {ScrollPanel} from '@/shared/ui/scroll-area'

import type {DefectRepairWorks} from '../hooks/useDefectRepairWorks'
import {useRepairPicker} from '../hooks/useRepairPicker'
import {RepairPickerTree} from './RepairPickerTree'

export function RepairPicker({
    catalog,
    codes,
    saving,
    blocked,
    onAdd,
    onDeleted,
    onCancel,
}: {
    catalog: DefectRepairWorks
    codes: string[]
    saving: boolean
    blocked: boolean
    onAdd: (codes: string[]) => void
    onDeleted: (works: CatalogItem[]) => void
    onCancel: () => void
}) {
    const {creation, editableCatalogId} = catalog
    const {
        search,
        filter,
        draft,
        setDraft,
        editable,
        activeCreation,
        afterDelete,
        afterSave,
        result,
        tree,
    } = useRepairPicker(catalog, codes)
    const disabled = blocked || saving
    return (
        <DialogContent
            className="font-catalogs flex h-[min(42rem,90vh)] flex-col gap-3 text-black sm:max-w-3xl"
            showCloseButton={!saving}
            aria-describedby={undefined}
        >
            <DialogTitle>Выберите ремонтные работы</DialogTitle>
            <div className="flex items-center gap-2">
                {(editableCatalogId !== undefined || draft) && (
                    <>
                        <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            title="Создать ремонтную работу"
                            aria-label="Создать ремонтную работу"
                            disabled={disabled || !creation}
                            onClick={() => setDraft(creation)}
                        >
                            <Plus className="size-5!" />
                        </Button>
                        <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            title="Изменить ремонтную работу"
                            aria-label="Изменить ремонтную работу"
                            disabled={disabled || !editable}
                            onClick={() => {
                                if (editable) setDraft({item: editable})
                            }}
                        >
                            <Pencil className="size-5!" />
                        </Button>
                        <DeleteRepairWork
                            items={catalog.items}
                            item={editable}
                            disabled={disabled}
                            onDeleted={(removed, works) => {
                                onDeleted(works)
                                afterDelete(removed, works)
                            }}
                        />
                    </>
                )}
                <div className="min-w-0 flex-1">
                    <CatalogSearchInput
                        label="Поиск по ремонтным работам"
                        placeholder="Поиск по коду или названию"
                        clearable
                        value={search}
                        onChange={filter}
                    />
                </div>
            </div>
            <ScrollPanel className="rounded-md border p-1">
                {catalog.loading && (
                    <output className="block p-3">Загрузка ремонтных работ…</output>
                )}
                {catalog.error && (
                    <p role="alert" className="p-3">
                        Не удалось загрузить справочник ремонтных работ.
                    </p>
                )}
                {!catalog.loading && (!catalog.error || tree.nodes.length > 0) && (
                    <RepairPickerTree {...tree} />
                )}
            </ScrollPanel>
            <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
                    Отмена
                </Button>
                <Button
                    type="button"
                    disabled={disabled || result.length === codes.length}
                    onClick={() => onAdd(result)}
                >
                    Добавить
                </Button>
            </div>
            <Dialog
                open={!!draft}
                onOpenChange={(open) => {
                    if (!saving && !open) setDraft(undefined)
                }}
            >
                {draft && (
                    <DialogContent
                        className="font-catalogs sm:max-w-3xl"
                        showCloseButton={!saving}
                        aria-describedby={undefined}
                    >
                        <DialogTitle>
                            {'item' in draft
                                ? 'Свойства ремонтной работы'
                                : 'Новая ремонтная работа'}
                        </DialogTitle>
                        <RepairWorkForm
                            entry={activeCreation ?? draft}
                            inDialog
                            saveUnavailable={
                                blocked ||
                                ('root' in draft ? !activeCreation : draft.item.id !== editable?.id)
                            }
                            onCancel={() => setDraft(undefined)}
                            onSaved={afterSave}
                        />
                    </DialogContent>
                )}
            </Dialog>
        </DialogContent>
    )
}
