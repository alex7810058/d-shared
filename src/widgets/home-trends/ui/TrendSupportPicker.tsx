import {Check, ChevronDown, X} from 'lucide-react'
import {useRef, type MouseEvent} from 'react'

import {cn} from '@/shared/lib/utils'
import {Badge} from '@/shared/ui/badge'
import {Button} from '@/shared/ui/button'
import {Command, CommandGroup, CommandItem, CommandList} from '@/shared/ui/command'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'

/** Показывает доступные опоры и позволяет снимать выбор с выбранных опор. */
export function TrendSupportPicker({
    supports,
    selectedSupports,
    toggleSupport,
    selectSupport,
    selectSupportRange,
}: {
    supports: number[]
    selectedSupports: number[]
    toggleSupport: (point: number) => void
    selectSupport: (point: number) => void
    selectSupportRange: (event: MouseEvent, point: number) => void
}) {
    const supportCommandRef = useRef<HTMLDivElement>(null)

    return (
        <>
            <span className="text-sm">Опоры</span>
            <Popover>
                <PopoverTrigger asChild>
                    <Button
                        type="button"
                        variant="outline"
                        aria-label="Опоры"
                        className="w-full justify-between font-normal"
                    >
                        Выберите опоры
                        <ChevronDown className="text-muted-foreground" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent
                    align="start"
                    className="w-60 p-0 select-none"
                    onOpenAutoFocus={(event) => {
                        event.preventDefault()
                        supportCommandRef.current?.focus()
                    }}
                >
                    <Command ref={supportCommandRef} tabIndex={0}>
                        <CommandList>
                            <CommandGroup>
                                {supports.map((point) => (
                                    <CommandItem
                                        key={point}
                                        value={String(point)}
                                        onClickCapture={(event) => selectSupportRange(event, point)}
                                        onSelect={() => selectSupport(point)}
                                        className={cn(
                                            'hover:bg-accent-10 data-[selected=true]:bg-accent-10 cursor-pointer select-none',
                                            selectedSupports.includes(point) &&
                                                'bg-blue-20 hover:bg-blue-20 data-[selected=true]:bg-blue-20 font-medium',
                                        )}
                                    >
                                        Опора {point}
                                        {selectedSupports.includes(point) && (
                                            <Check
                                                className="text-primary ml-auto"
                                                aria-label="Выбрана"
                                            />
                                        )}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>
            {selectedSupports.length > 0 && (
                <div className="flex flex-wrap gap-1.5" aria-label="Выбранные опоры">
                    {selectedSupports.map((point) => (
                        <Badge
                            key={point}
                            variant="secondary"
                            className="bg-accent-10 text-foreground gap-1.5 py-1 pr-1"
                        >
                            Опора {point}
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Убрать опору ${point}`}
                                className="hover:bg-accent size-5 rounded-full"
                                onClick={() => toggleSupport(point)}
                            >
                                <X className="size-3.5" />
                            </Button>
                        </Badge>
                    ))}
                </div>
            )}
        </>
    )
}
