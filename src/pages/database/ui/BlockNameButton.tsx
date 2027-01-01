import {useContext} from 'react'

import {TreeClipboardContext} from '@/features/equipment-tree'
import {Button} from '@/shared/ui/button'
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuTrigger,
} from '@/shared/ui/context-menu'

/** Выбор блока и копирование сохранённого блока рабочего агрегата по его имени. */
export function BlockNameButton({
    name,
    selected,
    onSelect,
    unitId,
    blockId,
    guarded,
}: {
    name: string
    selected: boolean
    onSelect: () => void
    unitId?: number
    blockId: string
    guarded: boolean
}) {
    const clipboard = useContext(TreeClipboardContext)
    const button = (
        <Button
            type="button"
            variant={selected ? 'secondary' : 'ghost'}
            aria-pressed={selected}
            className={
                selected
                    ? 'h-auto min-h-10 min-w-0 justify-start rounded-none bg-[#004c99] px-3 py-2 text-left text-white hover:bg-[#004c99] hover:text-white'
                    : 'h-auto min-w-0 justify-start px-3 text-left'
            }
            onClick={onSelect}
        >
            <span className="min-w-0 truncate" title={name}>
                {name}
            </span>
        </Button>
    )
    const copyBlock = clipboard?.copyBlock
    if (unitId === undefined || !copyBlock) return button
    return (
        <ContextMenu>
            <ContextMenuTrigger asChild>{button}</ContextMenuTrigger>
            <ContextMenuContent>
                <ContextMenuItem
                    disabled={guarded || clipboard?.busy}
                    onSelect={() => copyBlock(unitId, blockId)}
                >
                    Копировать блок
                </ContextMenuItem>
            </ContextMenuContent>
        </ContextMenu>
    )
}
