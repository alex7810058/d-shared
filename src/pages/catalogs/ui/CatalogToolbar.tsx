import {CopyPlus, Plus, Trash2} from 'lucide-react'

import type {CatalogItem} from '@/entities/catalog'
import {DeleteRepairWork} from '@/features/repair-work-editor'
import {Button} from '@/shared/ui/button'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'

type CatalogToolbarProps = {
    bearing?: {
        addMenuOpen: boolean
        onAddMenuOpenChange: (open: boolean) => void
        addingDisabled: boolean
        addingModelDisabled: boolean
        deletingDisabled: boolean
        onAddFirm: () => void
        onAddBearing: () => void
        onDelete: () => void
    }
    diagnostic?: {
        pending: boolean
        onCreate: () => void
        onCopy?: () => void
    }
    repairWork?: {
        items: CatalogItem[]
        item?: CatalogItem
        onDeleted: (item: CatalogItem) => void
        pending: boolean
        onCreate?: () => void
    }
}

/** Показывает доступные действия над записями справочника. */
export function CatalogToolbar({bearing, diagnostic, repairWork}: CatalogToolbarProps) {
    return (
        <>
            {bearing && (
                <div
                    aria-label="Действия с подшипниками"
                    className="flex shrink-0 flex-wrap gap-2 p-2"
                >
                    <Popover open={bearing.addMenuOpen} onOpenChange={bearing.onAddMenuOpenChange}>
                        <PopoverTrigger asChild>
                            <Button
                                type="button"
                                size="icon-xs"
                                className="rounded p-0 [&_svg]:size-5!"
                                variant="ghost"
                                aria-label="Добавить в справочник подшипников"
                                title="Добавить в справочник подшипников"
                                disabled={bearing.addingDisabled}
                            >
                                <Plus />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent
                            align="start"
                            aria-label="Добавить в справочник подшипников"
                            className="flex w-max flex-col gap-1 p-1"
                        >
                            <Button
                                type="button"
                                variant="ghost"
                                className="justify-start"
                                onClick={bearing.onAddFirm}
                            >
                                Добавить фирму
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                className="justify-start"
                                disabled={bearing.addingModelDisabled}
                                onClick={bearing.onAddBearing}
                            >
                                Добавить подшипник
                            </Button>
                        </PopoverContent>
                    </Popover>
                    <Button
                        type="button"
                        size="icon-xs"
                        className="rounded p-0 [&_svg]:size-5!"
                        variant="ghost"
                        aria-label="Удалить выбранную запись"
                        title="Удалить выбранную запись"
                        disabled={bearing.deletingDisabled}
                        onClick={bearing.onDelete}
                    >
                        <Trash2 />
                    </Button>
                </div>
            )}
            {diagnostic && (
                <div
                    aria-label="Действия с диагностическими параметрами"
                    className="flex shrink-0 flex-wrap gap-2 p-2"
                >
                    <Button
                        type="button"
                        size="icon-xs"
                        className="rounded p-0 [&_svg]:size-5!"
                        variant="ghost"
                        aria-label="Создать новый"
                        title="Создать новый"
                        disabled={diagnostic.pending}
                        onClick={diagnostic.onCreate}
                    >
                        <Plus />
                    </Button>
                    <Button
                        type="button"
                        size="icon-xs"
                        className="rounded p-0 [&_svg]:size-5!"
                        variant="ghost"
                        aria-label="Создать по примеру"
                        title="Создать по примеру"
                        disabled={!diagnostic.onCopy || diagnostic.pending}
                        onClick={diagnostic.onCopy}
                    >
                        <CopyPlus />
                    </Button>
                </div>
            )}
            {repairWork && (
                <div className="flex shrink-0 flex-wrap gap-2 p-2">
                    <Button
                        type="button"
                        size="icon-xs"
                        className="rounded p-0 [&_svg]:size-5!"
                        variant="ghost"
                        aria-label="Добавить ремонтную работу"
                        title="Добавить ремонтную работу"
                        disabled={repairWork.pending || !repairWork.onCreate}
                        onClick={repairWork.onCreate}
                    >
                        <Plus />
                    </Button>
                    <DeleteRepairWork
                        items={repairWork.items}
                        item={repairWork.item}
                        disabled={repairWork.pending}
                        onDeleted={repairWork.onDeleted}
                    />
                </div>
            )}
        </>
    )
}
