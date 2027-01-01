import {Ellipsis, Plus, Settings2} from 'lucide-react'
import {useId, useState} from 'react'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuTrigger,
} from '@/shared/ui/context-menu'
import {DataState} from '@/shared/ui/data-state'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'

import type {ReportProfile} from '../api/report-catalog'
import type {useReportSelection} from '../hooks/useReportSelection'
import {reportConditions} from '../utils/utils'

type Props = {
    items: ReportProfile[]
    defaultId: number
    selection: ReturnType<typeof useReportSelection>
    makeDefault: (id: number) => void
    onDelete: (item: ReportProfile) => void
    onSettings: () => void
    onCreate: (source?: ReportProfile) => void
}

export function ReportList(props: Props) {
    const {items, selection, onSettings} = props
    const {pending} = selection
    return (
        <section aria-label="Шаблоны отчётов">
            <div className="bg-gray-5 mb-2 flex items-center gap-1 rounded-sm p-1">
                <Button
                    size="icon-sm"
                    variant="ghost"
                    title="Параметры отчётов"
                    aria-label="Параметры отчётов"
                    onClick={onSettings}
                    disabled={pending}
                >
                    <Settings2 />
                </Button>
                <span className="ml-auto">
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={selection.pending}
                        title="Добавить шаблон"
                        onClick={() => props.onCreate()}
                        aria-label="Добавить шаблон"
                        className="text-base font-normal"
                    >
                        <Plus />
                        Добавить шаблон
                    </Button>
                </span>
            </div>
            {items.length ? (
                items.map((item) => <ReportRow key={item.id} {...props} item={item} />)
            ) : (
                <DataState title="Нет доступных шаблонов" />
            )}
        </section>
    )
}

function ReportRow({
    item,
    defaultId,
    selection,
    onDelete,
    onCreate,
    makeDefault,
}: Props & {item: ReportProfile}) {
    const conditionsId = useId()
    const active = selection.selected?.id === item.id
    const isDefault = item.id === defaultId
    const [menu, setMenu] = useState(false)
    const actions = [
        {label: 'По умолчанию', run: () => makeDefault(item.id)},
        {label: 'Создать копию', run: () => onCreate(item)},
        ...(item.isOwner ? [{label: 'Удалить', run: () => onDelete(item)}] : []),
    ]
    return (
        <ContextMenu
            onOpenChange={(open) => {
                if (open) selection.select(item.id)
            }}
        >
            <ContextMenuTrigger asChild disabled={selection.pending}>
                <div
                    className={cn(
                        'group flex min-h-8 items-center rounded-sm',
                        active ? 'bg-blue-20 hover:bg-blue-20' : 'hover:bg-accent-10',
                    )}
                >
                    <Button
                        variant="ghost"
                        size="sm"
                        aria-pressed={active}
                        aria-describedby={conditionsId}
                        aria-label={isDefault ? item.name + ' по умолчанию' : item.name}
                        disabled={selection.pending}
                        title={isDefault ? 'Шаблон по умолчанию' : item.name}
                        className="h-auto min-w-0 flex-1 justify-start px-2 py-2 text-left text-base font-normal whitespace-normal hover:bg-transparent"
                        onClick={() => selection.select(item.id)}
                        onDoubleClick={() => void selection.open(item)}
                    >
                        <span className={cn('min-w-0 wrap-anywhere', isDefault && 'font-bold')}>
                            {item.name}
                        </span>
                        <span id={conditionsId} className="sr-only">
                            {reportConditions(item)}
                        </span>
                    </Button>
                    <Popover
                        open={menu}
                        onOpenChange={(open) => {
                            if (open) selection.select(item.id)
                            setMenu(open)
                        }}
                    >
                        <PopoverTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={'Действия: ' + item.name}
                                title="Действия с шаблоном"
                                disabled={selection.pending}
                                className={cn(
                                    'hover:bg-transparent',
                                    !active &&
                                        'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
                                )}
                            >
                                <Ellipsis />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="bg-surface w-48 rounded-sm p-1">
                            {actions.map((action) => (
                                <Button
                                    key={action.label}
                                    variant="ghost"
                                    className="hover:bg-menu-hover h-10 w-full justify-start rounded-sm px-2 text-base font-normal"
                                    onClick={() => {
                                        setMenu(false)
                                        action.run()
                                    }}
                                >
                                    {action.label}
                                </Button>
                            ))}
                        </PopoverContent>
                    </Popover>
                </div>
            </ContextMenuTrigger>
            <ContextMenuContent>
                {actions.map((action) => (
                    <ContextMenuItem key={action.label} onSelect={action.run}>
                        {action.label}
                    </ContextMenuItem>
                ))}
            </ContextMenuContent>
        </ContextMenu>
    )
}
