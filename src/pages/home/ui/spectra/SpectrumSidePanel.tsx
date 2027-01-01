import {X} from 'lucide-react'
import type {ReactNode} from 'react'

import {Button} from '@/shared/ui/button'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

/** Обрамляет боковые панели просмотра спектров в стиле компактного макета. */
export function SpectrumSidePanel({
    id,
    title,
    label = title,
    onClose,
    children,
}: {
    id?: string
    title: string
    label?: string
    onClose?: () => void
    children: ReactNode
}) {
    return (
        <aside
            id={id}
            aria-label={label}
            className="border-gray-10 bg-surface min-w-0 overflow-hidden rounded-sm border shadow-sm"
        >
            <header className="bg-blue-80 text-ink-inverse flex h-10 items-center justify-between gap-2 pr-3 pl-4">
                <h3 className="truncate text-base leading-tight font-normal">{title}</h3>
                {onClose && (
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label={`Закрыть панель «${title}»`}
                                    className="text-ink-inverse hover:text-ink-inverse hover:bg-white/15 focus-visible:ring-white"
                                    onClick={onClose}
                                >
                                    <X className="size-4" aria-hidden="true" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>Закрыть</TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                )}
            </header>
            <div className="min-w-0 px-4 pt-2 pb-3">{children}</div>
        </aside>
    )
}
