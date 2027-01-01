import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'

import {useParameterValueInput} from '../hooks/useParameterValueInput'

type Props = {
    name: string
    value: number | null
    change: (value: number) => void
}

export function DiagnosisParameterValue({
    selected,
    label,
    ...props
}: Props & {
    selected: boolean
    label: string
}) {
    const [editing, setEditing] = useState(false)
    if (editing) return <ValueInput {...props} close={() => setEditing(false)} />
    return (
        <Button
            type="button"
            variant="ghost"
            aria-label={`Значение ${props.name} ${label}`}
            title="Временно изменить значение параметра"
            className="h-auto w-full min-w-5 justify-end p-0 text-[length:inherit] font-normal tabular-nums hover:bg-transparent hover:text-current"
            onClick={() => {
                if (selected) setEditing(true)
            }}
        >
            {label}
        </Button>
    )
}

function ValueInput({name, value, change, close}: Props & {close: () => void}) {
    const {field, finish} = useParameterValueInput(value, change, close)
    return (
        <Input
            {...field}
            inputMode="decimal"
            aria-label={'Значение ' + name}
            className="h-6 w-24 px-1 text-right"
            onBlur={finish}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === 'Escape') {
                    event.preventDefault()
                    event.stopPropagation()
                    if (event.key === 'Enter') finish()
                    else close()
                }
            }}
        />
    )
}
