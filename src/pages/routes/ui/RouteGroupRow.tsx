import {ChevronDown} from 'lucide-react'
import type {ComponentProps} from 'react'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {CollapsibleTrigger} from '@/shared/ui/collapsible'

/** Разделяет раскрытие ветки и выбор её строки в дереве маршрута. */
export function RouteGroupRow({
    label,
    open,
    selected,
    direction,
    onChoose,
    ...props
}: {
    label: string
    open: boolean
    selected: boolean
    direction?: boolean
    onChoose?: () => void
} & ComponentProps<'div'>) {
    return (
        <div
            {...props}
            className={cn(
                'hover:bg-accent-10 flex min-h-9.25 items-stretch',
                direction ? 'pl-5 font-semibold' : 'bg-gray-5 font-normal',
                selected && 'bg-blue-20 hover:bg-blue-20',
            )}
        >
            <CollapsibleTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    aria-label={`${open ? 'Свернуть' : 'Раскрыть'} ${label}`}
                    className="h-auto w-8 rounded-none p-0 hover:bg-transparent [&[aria-expanded=false]>svg]:-rotate-90"
                >
                    <ChevronDown className={direction ? 'size-3' : 'size-4'} aria-hidden="true" />
                </Button>
            </CollapsibleTrigger>
            <Button
                type="button"
                variant="ghost"
                disabled={!onChoose}
                aria-current={selected ? 'true' : undefined}
                onClick={onChoose}
                className="h-auto min-w-0 flex-1 justify-start rounded-none px-0 pr-2 text-base leading-none [font-weight:inherit] hover:bg-transparent"
            >
                <span className="truncate">{label}</span>
            </Button>
        </div>
    )
}
