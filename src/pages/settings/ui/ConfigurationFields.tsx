import {useId} from 'react'
import {useFormContext} from 'react-hook-form'

import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'

import type {ApplicationOptions, OptionsInput} from '../model/application-options'

const names = [
    ['plant', '1-й уровень'],
    ['house', '2-й уровень'],
    ['unit', '3-й уровень'],
    ['object', 'Объект'],
] as const

const limits = [
    ['minPrb', 'Мин. вероятность', '0–1'],
    ['maxStrength', 'Порог силы дефекта', '1–10'],
    ['maxDepth', 'Глубина истории', '1–200 дней'],
    ['maxInterval', 'Интервал прогноза', '1–200 дней'],
] as const

/** Показывает границы редактирования рядом с фактическими значениями профиля. */
export function ConfigurationFields({status}: {status: 'pending' | 'error' | 'success'}) {
    const id = useId()
    const {
        register,
        formState: {errors},
    } = useFormContext<OptionsInput, unknown, ApplicationOptions>()
    return (
        <div className="@container">
            <div className="grid gap-5 @min-[41rem]:grid-cols-[0.86fr_1.14fr]">
                <fieldset className="min-w-0">
                    <legend className="text-sm font-semibold">Названия сущностей иерархии</legend>
                    <div className="mt-4 grid gap-3">
                        {names.map(([key, label]) => (
                            <div key={key} className="grid grid-cols-[6rem_1fr] items-center gap-2">
                                <Label htmlFor={id + key} className="font-normal">
                                    {label}
                                </Label>
                                <Input
                                    id={id + key}
                                    className="min-w-0 px-2 text-sm"
                                    {...register(`hierarchy.${key}`)}
                                />
                            </div>
                        ))}
                    </div>
                </fieldset>
                <div className="border-gray-10 min-w-0 border-t pt-4 @min-[41rem]:border-t-0 @min-[41rem]:border-l @min-[41rem]:pt-0 @min-[41rem]:pl-5">
                    <fieldset className="min-w-0">
                        <legend className="text-sm font-semibold">Прогноз</legend>
                        {status === 'pending' ? (
                            <output className="text-ink-muted mt-4 block text-sm">
                                Загрузка параметров прогноза…
                            </output>
                        ) : (
                            <div className="mt-4 grid gap-3">
                                {limits.map(([key, label, range]) => {
                                    const days = key === 'maxDepth' || key === 'maxInterval'
                                    const invalid = Boolean(errors.prognosis?.[key])
                                    return (
                                        <div
                                            key={key}
                                            className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-3 gap-y-1 @min-[22rem]:grid-cols-[minmax(0,1fr)_5rem_4.5rem]"
                                        >
                                            <Label
                                                htmlFor={id + key}
                                                className="leading-5 font-normal"
                                            >
                                                {label}
                                            </Label>
                                            <Input
                                                id={id + key}
                                                inputMode={days ? 'numeric' : 'decimal'}
                                                aria-invalid={invalid}
                                                aria-describedby={id + key + '-range'}
                                                className="px-2 text-sm tabular-nums"
                                                {...register(`prognosis.${key}`)}
                                            />
                                            <span
                                                id={id + key + '-range'}
                                                className={
                                                    invalid
                                                        ? 'text-critical-text text-xs'
                                                        : 'text-ink-muted text-xs'
                                                }
                                            >
                                                {range}
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                        {status === 'error' && (
                            <output className="text-ink-muted mt-4 block text-sm">
                                Профиль сервера недоступен. Показаны местные настройки и значения по
                                умолчанию.
                            </output>
                        )}
                    </fieldset>
                </div>
            </div>
        </div>
    )
}
