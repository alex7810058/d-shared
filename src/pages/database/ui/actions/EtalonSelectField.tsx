import {useId} from 'react'

import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/shared/ui/select'

/** Показывает выбор одной записи каталога и связывает его с видимой подписью. */
export function EtalonSelectField({
    label,
    value,
    options,
    onChange,
    disabled,
}: {
    label: string
    value: string
    options: {value: string; label: string; disabled?: boolean}[]
    onChange: (value: string) => void
    disabled?: boolean
}) {
    const id = useId()
    return (
        <div className="grid min-w-0 gap-2">
            <label htmlFor={id}>{label}</label>
            <Select
                value={value}
                disabled={disabled || options.length === 0}
                onValueChange={onChange}
            >
                <SelectTrigger
                    id={id}
                    className="w-full min-w-0 *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:overflow-hidden"
                >
                    <SelectValue placeholder="Выберите значение" />
                </SelectTrigger>
                <SelectContent
                    position="popper"
                    align="start"
                    className="w-(--radix-select-trigger-width)"
                >
                    <SelectGroup>
                        {options.map((option) => (
                            <SelectItem
                                key={option.value}
                                value={option.value}
                                disabled={option.disabled}
                            >
                                <span className="wrap-anywhere">{option.label}</span>
                            </SelectItem>
                        ))}
                    </SelectGroup>
                </SelectContent>
            </Select>
        </div>
    )
}
