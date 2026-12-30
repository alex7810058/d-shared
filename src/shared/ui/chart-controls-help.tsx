import {CircleAlert} from 'lucide-react'

import {cn} from '../lib/utils'
import {Button} from './button'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from './tooltip'

/** Показывает доступные клавиши и жесты графика при наведении и фокусе. */
export function ChartControlsHelp({
    controls,
    description,
    wide = false,
}: {
    controls: ReadonlyArray<readonly [gesture: string, action: string]>
    description?: string
    wide?: boolean
}) {
    return (
        <TooltipProvider delayDuration={300}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Горячие клавиши графика"
                        className="text-accent-80"
                    >
                        <CircleAlert className="size-[1.6rem]" />
                    </Button>
                </TooltipTrigger>
                <TooltipContent
                    side="bottom"
                    align={wide ? 'end' : 'start'}
                    sideOffset={8}
                    className={cn(
                        'max-w-sm p-4 text-sm leading-relaxed',
                        wide && 'w-xl max-w-[calc(100vw-2rem)] text-pretty',
                    )}
                >
                    <p className="mb-2 font-semibold">Управление графиком</p>
                    <dl
                        className={cn(
                            'grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5',
                            wide && 'grid-cols-[minmax(0,2fr)_minmax(0,3fr)]',
                        )}
                    >
                        {controls.map(([gesture, action]) => (
                            <div key={gesture} className="contents">
                                <dt>{gesture}</dt>
                                <dd>{action}</dd>
                            </div>
                        ))}
                    </dl>
                    {description && <p className="mt-2">{description}</p>}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}
