import type {ComponentProps} from 'react'

import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from './select'

type Props = Omit<ComponentProps<typeof SelectTrigger>, 'value' | 'onChange'> & {
    value: string
    onValueChange: (value: string) => void
    options: {value: string; label: string; disabled?: boolean}[]
    selectedLabel?: string
    placeholder?: string
    name?: string
}

/** Отображает управляемый список shadcn; пустой пункт позволяет сбросить выбор. */
export function SelectField({
    value,
    onValueChange,
    options,
    selectedLabel,
    placeholder,
    name,
    disabled,
    ...props
}: Props) {
    const emptyValue = '__empty_selection__'
    return (
        <Select
            name={name}
            value={value || emptyValue}
            onValueChange={(next) => onValueChange(next === emptyValue ? '' : next)}
            disabled={disabled}
        >
            <SelectTrigger {...props} disabled={disabled}>
                <SelectValue placeholder={placeholder}>
                    {selectedLabel ??
                        options.find((option) => option.value === value)?.label ??
                        placeholder}
                </SelectValue>
            </SelectTrigger>
            <SelectContent position="popper">
                {options.length === 0 && (
                    <SelectItem value="__no_options__" disabled>
                        Нет доступных вариантов
                    </SelectItem>
                )}
                {options.map((option) => (
                    <SelectItem
                        key={option.value}
                        value={option.value || emptyValue}
                        disabled={option.disabled}
                    >
                        {option.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    )
}
