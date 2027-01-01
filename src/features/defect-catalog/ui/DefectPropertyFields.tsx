import {useId} from 'react'
import {Controller, useFormContext} from 'react-hook-form'

import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

import type {DefectProperties, DefectPropertyDraft} from '../model/defect-properties'

export function DefectPropertyFields({
    targets,
    pending,
}: {
    targets: DefectPropertyDraft['targets']
    pending: boolean
}) {
    const {register, control} = useFormContext<DefectProperties>()
    const targetId = useId()
    return (
        <fieldset disabled={pending} className="space-y-4">
            <Label className="in-catalogs:catalog-field-row in-catalogs:font-semibold grid gap-2">
                Название
                <Input
                    className="in-catalogs:catalog-field in-catalogs:h-8"
                    {...register('name')}
                />
            </Label>
            <fieldset className="border-gray-40 flex flex-wrap gap-3 rounded-lg border p-3">
                <legend className="px-1 font-semibold">Целевой элемент</legend>
                <div className="grid flex-1 gap-2">
                    <Label htmlFor={targetId}>Тип</Label>
                    <Controller
                        control={control}
                        name="targetClassId"
                        render={({field}) => (
                            <Select
                                value={
                                    targets.some((t) => t.targetClassId === field.value)
                                        ? String(field.value)
                                        : ''
                                }
                                onValueChange={(value) => field.onChange(Number(value))}
                                disabled={pending}
                            >
                                <SelectTrigger
                                    ref={field.ref}
                                    id={targetId}
                                    className="in-catalogs:catalog-field in-catalogs:h-8 w-full"
                                >
                                    <SelectValue placeholder="Выберите тип" />
                                </SelectTrigger>
                                <SelectContent>
                                    {targets.map(({targetClassId, label}) => (
                                        <SelectItem
                                            key={targetClassId}
                                            value={String(targetClassId)}
                                        >
                                            {label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    />
                </div>
                <Label className="grid w-26 gap-2">
                    Номер
                    <Input
                        aria-label="Номер целевого элемента"
                        className="in-catalogs:catalog-field in-catalogs:h-8"
                        type="number"
                        {...register('targetNumber', {valueAsNumber: true})}
                    />
                </Label>
            </fieldset>
        </fieldset>
    )
}
