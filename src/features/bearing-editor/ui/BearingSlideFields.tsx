import type {UseFormReturn} from 'react-hook-form'

import {Input} from '@/shared/ui/input'

import {bearingSlideGeometryGroups, type bearingSlideGeometryFields} from '../model/geometry-fields'
import type {BearingFormValues} from '../model/types'

type Props = {form: UseFormReturn<BearingFormValues>}

export function BearingSlideFields({form}: Props) {
    function renderField([name, label]: (typeof bearingSlideGeometryFields)[number]) {
        return (
            <label key={name} className="catalog-field-row">
                <span className="font-semibold">{label}</span>
                <Input
                    type="number"
                    step="any"
                    className="catalog-field h-8 tabular-nums"
                    {...form.register(name)}
                />
            </label>
        )
    }

    return (
        <div className="flex flex-col gap-3">
            <p className="text-sm">В полях зазора 0 означает, что зазор неизвестен.</p>
            {bearingSlideGeometryGroups.map(({title, fields}) =>
                title ? (
                    <fieldset
                        key={title}
                        className="border-gray-40 flex min-w-0 flex-col gap-4 rounded-lg border p-3"
                    >
                        <legend className="px-1 font-semibold">{title}</legend>
                        {fields.map(renderField)}
                    </fieldset>
                ) : (
                    fields.map(renderField)
                ),
            )}
        </div>
    )
}
