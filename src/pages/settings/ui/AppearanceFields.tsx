import {RotateCcw} from 'lucide-react'
import {useId} from 'react'
import {useController, useFormContext} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'

import {useAppearanceReset} from '../hooks/useAppearanceReset'
import type {ApplicationOptions, OptionsInput} from '../model/application-options'
import {ColorFields} from './appearance/ColorFields'

function AppearanceCheck({
    name,
    label,
}: {
    name:
        | 'showSmoothed'
        | 'showForecast'
        | 'repairJobs.auto'
        | `appearance.${'bold' | 'italic' | 'underline' | 'strikeout'}`
    label: string
}) {
    const id = useId()
    const {control} = useFormContext<OptionsInput, unknown, ApplicationOptions>()
    const {
        field: {ref, value, onChange, onBlur},
    } = useController({control, name})
    return (
        <div className="flex items-center gap-2">
            <Checkbox
                id={id}
                ref={ref}
                name={name}
                checked={value}
                onCheckedChange={onChange}
                onBlur={onBlur}
            />
            <Label htmlFor={id} className="cursor-pointer leading-5 font-normal">
                {label}
            </Label>
        </div>
    )
}

function FontFields() {
    const familyId = useId()
    const sizeId = useId()
    const {
        register,
        formState: {errors},
    } = useFormContext<OptionsInput, unknown, ApplicationOptions>()
    return (
        <fieldset className="min-w-0">
            <legend className="text-ink text-sm font-semibold">Шрифт меток</legend>
            <div className="mt-2 grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3">
                <div className="grid gap-1.5">
                    <Label htmlFor={familyId} className="font-normal">
                        Гарнитура
                    </Label>
                    <Input
                        id={familyId}
                        className="px-2 text-sm"
                        aria-invalid={Boolean(errors.appearance?.fontFamily)}
                        {...register('appearance.fontFamily')}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor={sizeId} className="font-normal">
                        Размер, пт
                    </Label>
                    <Input
                        id={sizeId}
                        className="px-2 text-sm tabular-nums"
                        type="number"
                        step="any"
                        aria-invalid={Boolean(errors.appearance?.fontSize)}
                        {...register('appearance.fontSize', {valueAsNumber: true})}
                    />
                </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <AppearanceCheck name="appearance.bold" label="Полужирный" />
                <AppearanceCheck name="appearance.italic" label="Курсив" />
                <AppearanceCheck name="appearance.underline" label="Подчёркнутый" />
                <AppearanceCheck name="appearance.strikeout" label="Зачёркнутый" />
            </div>
        </fieldset>
    )
}

function TrendAndJobFields() {
    const daysId = useId()
    const probabilityId = useId()
    const strengthId = useId()
    const {
        register,
        formState: {errors},
    } = useFormContext<OptionsInput, unknown, ApplicationOptions>()
    return (
        <fieldset className="min-w-0">
            <legend className="text-ink text-sm font-semibold">Тренды и работы</legend>
            <div className="mt-2 grid gap-2">
                <AppearanceCheck name="showSmoothed" label="Тренды сглаживания" />
                <AppearanceCheck name="showForecast" label="Тренды прогнозов" />
                <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-3">
                    <Label htmlFor={daysId} className="leading-5 font-normal">
                        Интервал прогноза тренда, дней
                    </Label>
                    <Input
                        id={daysId}
                        type="number"
                        step="1"
                        className="px-2 text-sm tabular-nums"
                        aria-invalid={Boolean(errors.forecastDays)}
                        {...register('forecastDays')}
                    />
                </div>
                <AppearanceCheck name="repairJobs.auto" label="Генерация работ" />
                <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-x-3 gap-y-2">
                    <Label htmlFor={probabilityId} className="leading-5 font-normal">
                        Мин. вероятность для работ
                    </Label>
                    <Input
                        id={probabilityId}
                        className="px-2 text-sm tabular-nums"
                        inputMode="decimal"
                        aria-invalid={Boolean(errors.repairJobs?.minPrb)}
                        {...register('repairJobs.minPrb')}
                    />
                    <Label htmlFor={strengthId} className="leading-5 font-normal">
                        Мин. сила для работ
                    </Label>
                    <Input
                        id={strengthId}
                        className="px-2 text-sm tabular-nums"
                        inputMode="decimal"
                        aria-invalid={Boolean(errors.repairJobs?.minStrength)}
                        {...register('repairJobs.minStrength')}
                    />
                </div>
            </div>
        </fieldset>
    )
}

/** Оформление, сглаживание и подбор работ на вкладке «Вид». */
export function AppearanceFields() {
    const reset = useAppearanceReset()
    return (
        <div className="@container">
            <div className="grid gap-5 @min-[40rem]:grid-cols-2">
                <ColorFields />
                <div className="border-gray-10 grid min-w-0 gap-4 border-t pt-4 @min-[40rem]:border-t-0 @min-[40rem]:border-l @min-[40rem]:pt-0 @min-[40rem]:pl-5">
                    <FontFields />
                    <TrendAndJobFields />
                </div>
            </div>
            <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4 text-sm"
                onClick={reset}
            >
                <RotateCcw aria-hidden="true" />
                Сбросить
            </Button>
        </div>
    )
}
