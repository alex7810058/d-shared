import {ChevronsUpDown} from 'lucide-react'
import {useId, useState} from 'react'

import {defaultHierarchy, useHierarchyNames} from '@/entities/application-settings'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/shared/ui/command'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'

const labels = {
    aggregate: {
        label: defaultHierarchy.unit,
        placeholder: 'Выберите агрегат',
        search: 'Поиск агрегата',
        empty: 'Агрегаты не найдены',
    },
    etalon: {
        label: 'Эталон',
        placeholder: 'Выберите эталон',
        search: 'Поиск эталона',
        empty: 'Эталоны не найдены',
    },
}

type EquipmentOption = {value: string; label: string; identifier?: string}

/** Позволяет выбрать агрегат или эталон по названию либо идентификатору. */
export function EquipmentSelect({
    kind,
    id,
    label,
    value,
    onValueChange,
    options,
    disabled,
    className,
}: {
    kind: keyof typeof labels
    id?: string
    label?: string
    value: string
    onValueChange: (value: string) => void
    options: EquipmentOption[]
    disabled?: boolean
    className?: string
}) {
    const [open, setOpen] = useState(false)
    if (disabled && open) setOpen(false)
    const valueId = useId()
    const {unit} = useHierarchyNames()
    const texts =
        kind === 'aggregate' && unit.trim() && unit !== defaultHierarchy.unit
            ? {
                  label: unit,
                  placeholder: `Выбор — ${unit}`,
                  search: `Поиск — ${unit}`,
                  empty: 'Нет совпадений',
              }
            : labels[kind]
    const {placeholder, search, empty} = texts
    const selected = options.find((option) => option.value === value)
    const selectedLabel = selected?.identifier
        ? `${selected.label} (${selected.identifier})`
        : (selected?.label ?? placeholder)
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    id={id}
                    type="button"
                    aria-label={label ?? texts.label}
                    aria-describedby={valueId}
                    variant="outline"
                    disabled={disabled}
                    className={cn('w-full min-w-0 justify-between font-normal', className)}
                >
                    <span id={valueId} className="truncate" title={selectedLabel}>
                        {selectedLabel}
                    </span>
                    <ChevronsUpDown aria-hidden="true" />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                aria-label={label ?? texts.label}
                className="w-(--radix-popover-trigger-width) max-w-(--radix-popover-content-available-width) min-w-[min(18rem,var(--radix-popover-content-available-width))] p-0"
            >
                <Command
                    defaultValue={selected ? `#${value}` : undefined}
                    vimBindings={false}
                    label={search}
                    className="max-h-(--radix-popover-content-available-height)"
                >
                    <CommandInput placeholder="Поиск по названию или идентификатору" />
                    <CommandList className="max-h-48 min-h-0">
                        <CommandEmpty>{empty}</CommandEmpty>
                        <CommandGroup>
                            {options.map((option) => (
                                <CommandItem
                                    key={option.value}
                                    value={`#${option.value}`}
                                    keywords={[option.label, option.identifier ?? '']}
                                    aria-label={
                                        option.identifier
                                            ? `${option.label} (${option.identifier})`
                                            : option.label
                                    }
                                    className={cn(
                                        'hover:bg-accent-10 data-[selected=true]:bg-accent-10',
                                        option.value === value &&
                                            'bg-blue-20 hover:bg-blue-20 data-[selected=true]:bg-blue-20',
                                    )}
                                    onSelect={() => {
                                        onValueChange(option.value)
                                        setOpen(false)
                                    }}
                                >
                                    <span className="min-w-0 truncate" title={option.label}>
                                        {option.label}
                                    </span>
                                    {option.identifier && (
                                        <span
                                            className="ml-auto max-w-24 shrink-0 truncate"
                                            title={option.identifier}
                                        >
                                            {option.identifier}
                                        </span>
                                    )}
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    )
}
