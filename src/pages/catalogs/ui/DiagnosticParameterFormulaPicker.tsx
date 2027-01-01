import {SquareFunction} from 'lucide-react'

import {parameterExpressionVocabulary} from '@/entities/catalog'
import {Button} from '@/shared/ui/button'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'
import {ScrollPanel} from '@/shared/ui/scroll-area'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

type SymbolOption = {symbol: string; label: string; arguments?: 1 | 2; example?: string}

const {operators, variables, constants, functions} = parameterExpressionVocabulary
const groups: {title: string; options: readonly SymbolOption[]}[] = [
    {title: 'Знаки', options: operators},
    {title: 'Переменные', options: variables},
    {title: 'Константы', options: constants},
    {title: 'Функции', options: functions},
]

export function DiagnosticParameterFormulaPicker({
    label,
    disabled,
    isEditor,
    insert,
}: {
    label: string
    disabled?: boolean
    isEditor: (target: EventTarget | null) => boolean
    insert: (symbol: string, argumentsCount?: 1 | 2) => void
}) {
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-blue-80 hover:bg-accent-10 hover:text-blue-80"
                    title="Вставить в формулу"
                    aria-label={`Вставить в поле «${label}»`}
                    disabled={disabled}
                >
                    <SquareFunction aria-hidden="true" />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                aria-label="Вставка в формулу"
                side="right"
                className="w-72 max-w-[calc(100vw-1rem)] p-2"
                onInteractOutside={(event) => {
                    if (isEditor(event.target)) event.preventDefault()
                }}
            >
                <ScrollPanel className="max-h-[calc(var(--radix-popover-content-available-height)-1.25rem)]">
                    <TooltipProvider delayDuration={250} disableHoverableContent>
                        {groups.map(({title, options}) => (
                            <section
                                key={title}
                                aria-label={title}
                                className="border-border px-1 py-2 first:pt-0 last:pb-0 [&:not(:first-child)]:border-t"
                            >
                                <h4 className="mb-1 text-sm font-semibold">{title}</h4>
                                <div className="flex flex-wrap gap-1">
                                    {options.map(
                                        ({
                                            symbol,
                                            label: symbolLabel,
                                            arguments: count,
                                            example,
                                        }) => {
                                            const operator = title === 'Знаки'
                                            const button = (
                                                <Button
                                                    key={symbol}
                                                    type="button"
                                                    variant="ghost"
                                                    size="xs"
                                                    className="hover:bg-accent-10 min-w-6 font-mono text-sm"
                                                    title={operator ? symbolLabel : undefined}
                                                    aria-label={
                                                        operator
                                                            ? `${symbolLabel} (${symbol})`
                                                            : undefined
                                                    }
                                                    onClick={() => insert(symbol, count)}
                                                >
                                                    {symbol}
                                                </Button>
                                            )
                                            return operator ? (
                                                button
                                            ) : (
                                                <Tooltip key={symbol}>
                                                    <TooltipTrigger asChild>
                                                        {button}
                                                    </TooltipTrigger>
                                                    <TooltipContent
                                                        sideOffset={6}
                                                        className="z-60 max-w-64 text-left text-wrap"
                                                    >
                                                        {symbolLabel}
                                                        {example && (
                                                            <code className="text-blue-20 mt-1 block font-mono">
                                                                {example}
                                                            </code>
                                                        )}
                                                    </TooltipContent>
                                                </Tooltip>
                                            )
                                        },
                                    )}
                                </div>
                            </section>
                        ))}
                    </TooltipProvider>
                </ScrollPanel>
            </PopoverContent>
        </Popover>
    )
}
