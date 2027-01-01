import {useId} from 'react'
import {Controller, useFormContext} from 'react-hook-form'

import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'

import type {ApplicationOptions, OptionsInput} from '../../model/application-options'

const colors = [
    ['spectrumBackground', 'Фон окна спектров'],
    ['dialogBackground', 'Фон диалогов'],
    ['windowBackground', 'Фон остальных окон'],
    ['activeLabelBackground', 'Фон активных меток'],
    ['activeLabelText', 'Текст активных меток'],
    ['inactiveLabelBackground', 'Фон неактивных меток'],
    ['inactiveLabelText', 'Текст неактивных меток'],
    ['harmonicsColor', 'Гармоники'],
] as const

/** Показывает образец и точное значение каждого цвета в порядке строк Legacy. */
export function ColorFields() {
    const id = useId()
    const {control} = useFormContext<OptionsInput, unknown, ApplicationOptions>()
    return (
        <fieldset className="@container min-w-0">
            <legend className="text-ink text-sm font-semibold">Цвета</legend>
            <div className="mt-2 grid gap-2">
                {colors.map(([key, label]) => (
                    <Controller
                        key={key}
                        control={control}
                        name={`appearance.${key}`}
                        render={({field}) => (
                            <div className="flex items-center gap-3">
                                <Label
                                    htmlFor={`${id}-${key}`}
                                    className="min-w-0 flex-1 cursor-pointer leading-5 font-normal"
                                >
                                    {label}
                                </Label>
                                <span
                                    aria-hidden="true"
                                    className="text-gray-60 hidden font-mono text-xs uppercase @min-[19rem]:inline"
                                >
                                    {field.value}
                                </span>
                                <Input
                                    {...field}
                                    id={`${id}-${key}`}
                                    type="color"
                                    title={`${label} · ${field.value.toUpperCase()}`}
                                    className="h-7 w-12 shrink-0 cursor-pointer p-0.5 [&::-moz-color-swatch]:rounded-sm [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-sm [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
                                />
                            </div>
                        )}
                    />
                ))}
            </div>
        </fieldset>
    )
}
