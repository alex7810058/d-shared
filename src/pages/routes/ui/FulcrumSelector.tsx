import {useState} from 'react'

import {Input} from '@/shared/ui/input'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {SelectField} from '@/shared/ui/select-field'

interface Props {
    id: string
    value: number
    fulcrums: number[]
    adding: boolean
    disabled: boolean
    onChange: (value: number) => void
    onBlur: () => void
    invalid: boolean
    defaultSource?: 'list' | 'number'
    max?: number
}

/** Выбирает опору из конфигурации либо принимает её номер без создания физической опоры. */
export function FulcrumSelector({
    id,
    value,
    fulcrums,
    adding,
    disabled,
    onChange,
    onBlur,
    invalid,
    defaultSource,
    max,
}: Props) {
    const [source, setSource] = useState<'list' | 'number'>(
        defaultSource ?? (fulcrums.includes(value) ? 'list' : 'number'),
    )
    return (
        <fieldset
            className={
                adding
                    ? 'border-gray-10 grid min-w-0 gap-2 rounded-sm border px-3 pb-3'
                    : 'grid min-w-0 gap-2'
            }
        >
            {adding && <legend className="text-ink-muted px-1 text-sm">Выбор опоры</legend>}
            {adding && (
                <SegmentedControl
                    aria-label="Выбор опоры"
                    value={source}
                    onValueChange={(next) => {
                        setSource(next)
                        if (next === 'list' && !fulcrums.includes(value)) onChange(fulcrums[0]!)
                    }}
                    options={[
                        {
                            value: 'list',
                            label: 'Из конфигурации',
                            disabled: disabled || !fulcrums.length,
                        },
                        {value: 'number', label: 'По номеру', disabled},
                    ]}
                />
            )}
            {adding && source === 'number' ? (
                <Input
                    id={id}
                    aria-label="Номер опоры"
                    type="number"
                    min={1}
                    max={max}
                    step={1}
                    value={value || ''}
                    disabled={disabled}
                    aria-invalid={invalid}
                    onBlur={onBlur}
                    onChange={(event) => onChange(event.target.valueAsNumber || 0)}
                />
            ) : (
                <SelectField
                    id={id}
                    aria-label="Номер опоры"
                    value={String(value)}
                    disabled={disabled || !adding}
                    options={(adding ? fulcrums : [value]).map((number) => ({
                        value: String(number),
                        label: String(number),
                    }))}
                    className="w-full min-w-0"
                    onValueChange={(number) => onChange(Number(number))}
                />
            )}
        </fieldset>
    )
}
