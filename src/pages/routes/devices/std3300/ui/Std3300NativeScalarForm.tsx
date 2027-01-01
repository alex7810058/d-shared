import {useEffect} from 'react'
import {Controller, useForm} from 'react-hook-form'

import {SelectField} from '@/shared/ui/select-field'

import {
    std3300NativeFilters,
    std3300NativeUpperFrequencies,
    type Std3300NativeChange,
    type Std3300NativeScalar,
} from '../api/std3300-native-editor'

const units: Record<Std3300NativeScalar['units'], string> = {
    Unknown: 'Не указаны',
    Acceleration: 'м/с²',
    Speed: 'мм/с',
    Micrometers: 'мкм',
    Hertz: 'Гц',
    Rpm: 'об/мин',
    Percent: '%',
    Radians: 'рад',
    Degrees: '°',
}
const editableUnits = ['Acceleration', 'Speed', 'Micrometers'] as const
const unitOptions = editableUnits.map((value) => ({value, label: units[value]}))
const frequencyOptions = (values: readonly number[]) =>
    values.map((value) => ({value: String(value), label: value + ' Гц'}))

export function Std3300NativeScalarForm({
    formId,
    scalar,
    disabled,
    onDirty,
    onSubmit,
}: {
    formId: string
    scalar: Std3300NativeScalar
    disabled: boolean
    onDirty: (value: boolean) => void
    onSubmit: (value: Std3300NativeChange) => void
}) {
    const {
        control,
        formState: {isDirty},
        handleSubmit,
        reset,
    } = useForm({
        defaultValues: {
            units: scalar.units,
            filterFrequency: String(scalar.filterFrequency),
            upperFrequency: String(scalar.upperFrequency),
        },
    })
    useEffect(() => {
        onDirty(isDirty)
        return () => onDirty(false)
    }, [isDirty, onDirty])

    const fields = [
        {
            name: 'units',
            label: 'Единицы измерения',
            options: unitOptions,
            selectedLabel: units[scalar.units],
            editable: scalar.unitsEditable,
        },
        {
            name: 'filterFrequency',
            label: 'Нижняя частота диапазона',
            options: frequencyOptions(std3300NativeFilters),
            selectedLabel: scalar.filterFrequency + ' Гц',
            editable: scalar.filterFrequencyEditable,
        },
        {
            name: 'upperFrequency',
            label: 'Верхняя частота диапазона',
            options: frequencyOptions(std3300NativeUpperFrequencies),
            selectedLabel: scalar.upperFrequency + ' Гц',
            editable: scalar.upperFrequencyEditable,
        },
    ] as const

    return (
        <form
            id={formId}
            aria-label="Нативные параметры СТД-3300"
            className="@container max-w-150 space-y-2"
            onReset={(event) => {
                event.preventDefault()
                reset()
            }}
            onSubmit={handleSubmit((values) => {
                const change: Std3300NativeChange = {ordinal: scalar.ordinal}
                const selectedUnit = editableUnits.find((value) => value === values.units)
                if (selectedUnit && selectedUnit !== scalar.units) change.units = selectedUnit
                if (Number(values.filterFrequency) !== scalar.filterFrequency)
                    change.filterFrequency = Number(values.filterFrequency)
                if (Number(values.upperFrequency) !== scalar.upperFrequency)
                    change.upperFrequency = Number(values.upperFrequency)
                onSubmit(change)
            })}
        >
            {fields.map(({name, label, options, selectedLabel, editable}) => (
                <Controller
                    key={name}
                    name={name}
                    control={control}
                    render={({field}) => (
                        <div className="grid min-w-0 items-center gap-x-4 gap-y-1 text-sm @md:grid-cols-[2fr_3fr]">
                            {editable ? (
                                <>
                                    <label htmlFor={formId + name}>{label}</label>
                                    <SelectField
                                        id={formId + name}
                                        className="w-full min-w-0"
                                        value={field.value}
                                        options={options}
                                        onValueChange={field.onChange}
                                        disabled={disabled}
                                    />
                                </>
                            ) : (
                                <>
                                    <span>{label}</span>
                                    <span>{selectedLabel}</span>
                                </>
                            )}
                        </div>
                    )}
                />
            ))}
        </form>
    )
}
