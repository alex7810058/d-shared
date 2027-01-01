import type {ComponentProps} from 'react'

import {Button} from '@/shared/ui/button'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/shared/ui/tooltip'

/** Показывает маркировку в одну строку и сохраняет полный текст для подсказки. */
export function BearingResultButton({
    name,
    context,
    title,
    ...props
}: ComponentProps<'button'> & {name: string; context?: string}) {
    const button = (
        <Button
            type="button"
            variant="ghost"
            title={context ? undefined : (title ?? name)}
            aria-label={context ? `${name}, ${context}` : undefined}
            className="hover:bg-accent-10 aria-pressed:bg-blue-20 aria-pressed:hover:bg-blue-20 h-8 w-full min-w-0 justify-start px-1.5 text-left text-sm font-normal hover:text-current"
            {...props}
        >
            <span className="min-w-0 truncate">{name}</span>
        </Button>
    )
    return context ? (
        <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent>
                {name} · {context}
            </TooltipContent>
        </Tooltip>
    ) : (
        button
    )
}
