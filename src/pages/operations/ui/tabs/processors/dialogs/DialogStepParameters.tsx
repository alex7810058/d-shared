import {useEffect} from 'react'
import {useForm, useWatch} from 'react-hook-form'

import type {ProcessorParameter, ProcessorRecord} from '@/pages/operations/model/processor.ts'
import {
    isParameterEnabled,
    isParameterVisible,
    normalizeStepParameters,
    readParameterValue,
} from '@/pages/operations/utils/step-parameters.ts'
import {Button} from '@/shared/ui/button.tsx'
import {Checkbox} from '@/shared/ui/checkbox.tsx'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input.tsx'
import {Label} from '@/shared/ui/label.tsx'
import {SelectField} from '@/shared/ui/select-field.tsx'
import {cn} from '@/shared/lib/utils'

interface DialogStepParametersProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    processor: ProcessorRecord | null
    parameters: Record<string, unknown>
    onSubmit: (parameters: Record<string, unknown>) => void
}

function numericStep(param: ProcessorParameter): number {
    const increment = param.legacyNumericInput?.increment
    return typeof increment === 'number' && increment > 0 ? increment : 1
}

function decimalPlaces(param: ProcessorParameter): number {
    const places = param.legacyNumericInput?.decimalPlaces
    return typeof places === 'number' && places >= 0 ? places : 0
}

/** Диалог настройки параметров одного шага сборки. */
export function DialogStepParameters({
    open,
    onOpenChange,
    processor,
    parameters,
    onSubmit,
}: DialogStepParametersProps) {
    const {register, handleSubmit, reset, control, setValue} = useForm<{
        values: Record<string, unknown>
    }>({
        defaultValues: {values: {}},
    })

    useEffect(() => {
        if (open && processor) {
            reset({values: normalizeStepParameters(processor, parameters)})
        }
    }, [open, processor, parameters, reset])

    const values = useWatch({control, name: 'values'}) ?? {}

    if (!processor) return null

    const visibleParameters = processor.parameters.filter((param) =>
        isParameterVisible(param, values),
    )

    const submit = (data: {values: Record<string, unknown>}) => {
        onSubmit(normalizeStepParameters(processor, data.values))
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className="max-w-150 min-w-150"
                onOpenAutoFocus={(e) => e.preventDefault()}
            >
                <DialogHeader>
                    <DialogTitle>Шаг «{processor.name}»</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit(submit)} className="space-y-4 pt-1">
                    {visibleParameters.length === 0 ? (
                        <p className="text-sm text-gray-500 italic">
                            У обработчика нет настраиваемых параметров
                        </p>
                    ) : (
                        <div className="max-h-[80vh] space-y-0">
                            {visibleParameters.map((param, paramIndex) => {
                                const enabled = isParameterEnabled(param, values)
                                const fieldId = `step-param-${param.key}`
                                const value = readParameterValue(values, param.key)
                                return (
                                    <div
                                        key={param.key}
                                        className={cn(
                                            'space-y-1.5',
                                            (param.type !== 'boolean' && paramIndex > 0) && 'my-3'
                                        )}
                                    >
                                        {param.type !== 'boolean' && (
                                            <Label
                                                className="text-md font-semibold"
                                                htmlFor={fieldId}
                                            >
                                                {param.label}
                                                {param.unit ? `, ${param.unit}` : ''}
                                            </Label>
                                        )}
                                        {param.type === 'boolean' ? (
                                            <label
                                                htmlFor={fieldId}
                                                className="flex min-h-8 items-center gap-2 text-sm"
                                            >
                                                <Checkbox
                                                    id={fieldId}
                                                    checked={value === true}
                                                    disabled={!enabled}
                                                    onCheckedChange={(checked) =>
                                                        setValue(
                                                            `values.${param.key}`,
                                                            checked === true,
                                                            {shouldDirty: true},
                                                        )
                                                    }
                                                />
                                                {param.label}
                                            </label>
                                        ) : param.type === 'enum' ? (
                                            <SelectField
                                                id={fieldId}
                                                className="w-full"
                                                value={typeof value === 'string' ? value : ''}
                                                disabled={!enabled}
                                                placeholder="Не выбрано"
                                                options={[
                                                    ...(Array.isArray(param.options)
                                                        ? param.options
                                                        : []
                                                    ).map((option) => ({
                                                        value: option.value,
                                                        label: option.label ?? option.value,
                                                    })),
                                                    ...(Array.isArray(param.unsupportedOptions)
                                                        ? param.unsupportedOptions
                                                        : []
                                                    ).map((option) => ({
                                                        value: option.value,
                                                        label: `${option.label ?? option.value} (не поддерживается)`,
                                                    })),
                                                ]}
                                                onValueChange={(next) =>
                                                    setValue(`values.${param.key}`, next, {
                                                        shouldDirty: true,
                                                    })
                                                }
                                            />
                                        ) : param.type === 'integer' || param.type === 'number' ? (
                                            <Input
                                                id={fieldId}
                                                type="number"
                                                step={numericStep(param)}
                                                min={param.legacyNumericInput?.min}
                                                max={param.legacyNumericInput?.max}
                                                disabled={!enabled}
                                                {...register(`values.${param.key}`, {
                                                    setValueAs: (raw) => {
                                                        if (raw === '' || raw === null) return 0
                                                        const numeric = Number(raw)
                                                        return Number.isFinite(numeric)
                                                            ? Number(
                                                                  numeric.toFixed(
                                                                      decimalPlaces(param),
                                                                  ),
                                                              )
                                                            : 0
                                                    },
                                                })}
                                            />
                                        ) : (
                                            <Input
                                                id={fieldId}
                                                disabled={!enabled}
                                                {...register(`values.${param.key}`)}
                                            />
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    )}

                    <DialogFooter className="mt-7">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Отмена
                        </Button>
                        <Button type="submit">Сохранить</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
