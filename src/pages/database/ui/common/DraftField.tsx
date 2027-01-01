import type {ReactNode} from 'react'

import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import {textValue} from '../../utils/utils'

type Props = {
    label: ReactNode
    ariaLabel?: string
    value: unknown
    onChange: (value: string) => void
    options?: {value: string; label: string}[]
    disabled?: boolean
    horizontal?: boolean
    inputMode?: 'numeric' | 'decimal'
    numberStep?: 1 | 0.1 | 'any'
    allowFraction?: boolean
}

export function DraftField({
    label,
    ariaLabel,
    value,
    onChange,
    options,
    disabled,
    inputMode,
    horizontal,
    numberStep,
    allowFraction,
}: Props) {
    const acceptsNumber = (value: string) => {
        if (numberStep === undefined) return true
        if (allowFraction || numberStep === 'any') return /^-?\d*(?:\.\d*)?$/.test(value)
        if (numberStep === 1) return /^-?\d*$/.test(value)
        return /^-?\d*(?:\.\d?)?$/.test(value)
    }
    return (
        <div
            className={
                horizontal
                    ? 'grid items-center gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4'
                    : 'space-y-1.5'
            }
        >
            <p
                className={
                    horizontal
                        ? 'text-sm font-semibold'
                        : 'text-muted-foreground text-xs font-medium'
                }
            >
                {label}
            </p>
            {options ? (
                <SelectField
                    className="w-full"
                    aria-label={ariaLabel ?? (typeof label === 'string' ? label : undefined)}
                    value={textValue(value)}
                    onValueChange={onChange}
                    options={options}
                    disabled={disabled}
                    placeholder="Выберите значение"
                />
            ) : (
                <Input
                    aria-label={ariaLabel ?? (typeof label === 'string' ? label : undefined)}
                    value={textValue(value)}
                    type={numberStep === undefined ? 'text' : 'number'}
                    step={numberStep}
                    onKeyDown={(event) => {
                        if (
                            numberStep === undefined ||
                            event.ctrlKey ||
                            event.metaKey ||
                            event.altKey
                        )
                            return
                        if (
                            event.key.length === 1 &&
                            (!/[\d.-]/.test(event.key) ||
                                (numberStep === 1 && !allowFraction && event.key === '.'))
                        )
                            event.preventDefault()
                    }}
                    onPaste={(event) => {
                        if (!acceptsNumber(event.clipboardData.getData('text')))
                            event.preventDefault()
                    }}
                    onChange={(event) => {
                        if (acceptsNumber(event.target.value)) onChange(event.target.value)
                    }}
                    disabled={disabled}
                    inputMode={inputMode}
                />
            )}
        </div>
    )
}
