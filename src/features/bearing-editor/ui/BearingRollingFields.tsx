import type {UseFormReturn} from 'react-hook-form'

import {Input} from '@/shared/ui/input'

import {
    bearingRollingCoefficientFields,
    bearingRollingGeometryFields,
} from '../model/geometry-fields'
import type {BearingFormValues} from '../model/types'

type Props = {form: UseFormReturn<BearingFormValues>; isCoefFirm: boolean}

export function BearingRollingFields({form, isCoefFirm}: Props) {
    const fields = isCoefFirm ? bearingRollingCoefficientFields : bearingRollingGeometryFields

    return (
        <div className="flex flex-col gap-4">
            {fields.map(([name, label]) => (
                <label key={name} className="catalog-field-row">
                    <span className="font-semibold">{label}</span>
                    <Input
                        type="number"
                        step="any"
                        className="catalog-field h-8 tabular-nums"
                        {...form.register(name)}
                    />
                </label>
            ))}
        </div>
    )
}
