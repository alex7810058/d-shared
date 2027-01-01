import {useId} from 'react'
import {useController, type Control, type UseFormRegisterReturn} from 'react-hook-form'

import {Checkbox} from '@/shared/ui/checkbox'
import {Label} from '@/shared/ui/label'

import type {ParameterDraft} from '../model/diagnostic-parameter-draft'
import {zoneUnitLabel, type ParameterZoneField} from '../model/diagnostic-parameter-fields'
import {DiagnosticParameterExpressionControl} from './DiagnosticParameterExpressionControl'

export function DiagnosticParameterZoneField({
    label,
    unitKey,
    control,
    input,
    error,
    disabled,
}: {
    label: string
    unitKey: ParameterZoneField['unitKey']
    control: Control<ParameterDraft>
    input: UseFormRegisterReturn<ParameterZoneField['key']>
    error?: string
    disabled: boolean
}) {
    const id = useId()
    const {
        field: {value, onChange, onBlur, ref},
    } = useController({control, name: unitKey})
    return (
        <div className="catalog-field-row items-start">
            <div className="flex min-w-0 flex-col gap-2 py-1">
                <label id={id + '-label'} htmlFor={id} className="font-semibold wrap-anywhere">
                    {label}
                </label>
                <div className="flex items-start gap-2">
                    <Checkbox
                        id={id + '-channels'}
                        aria-labelledby={id + '-label ' + id + '-channels-label'}
                        checked={!value}
                        onCheckedChange={(checked) => onChange(checked !== true)}
                        onBlur={onBlur}
                        ref={ref}
                        disabled={disabled}
                    />
                    <Label
                        id={id + '-channels-label'}
                        htmlFor={id + '-channels'}
                        className="leading-tight"
                    >
                        Выражена в каналах
                    </Label>
                </div>
            </div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <DiagnosticParameterExpressionControl
                    id={id}
                    label={label}
                    control={control}
                    describedBy={id + '-unit'}
                    input={input}
                    error={error}
                    disabled={disabled}
                />
                <span id={id + '-unit'} className="py-1">
                    {zoneUnitLabel(value)}
                </span>
            </div>
        </div>
    )
}
