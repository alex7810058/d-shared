import {useId} from 'react'
import {useController, useFormContext} from 'react-hook-form'

import {Checkbox} from '@/shared/ui/checkbox'
import {Label} from '@/shared/ui/label'

import type {ApplicationOptions, OptionsInput} from '../model/application-options'

/** Флажок действует в текущем сеансе для следующих запусков диагностики. */
export function GeneralFields() {
    const id = useId()
    const {control} = useFormContext<OptionsInput, unknown, ApplicationOptions>()
    const {
        field: {ref, value, onChange, onBlur},
    } = useController({control, name: 'installVibration'})
    return (
        <fieldset>
            <legend className="text-base font-semibold">Диагностика</legend>
            <div className="mt-4 flex items-start gap-3">
                <Checkbox
                    className="mt-0.5"
                    id={id}
                    ref={ref}
                    checked={value}
                    onCheckedChange={onChange}
                    onBlur={onBlur}
                    aria-describedby={id + '-hint'}
                />
                <div>
                    <Label htmlFor={id} className="cursor-pointer text-base leading-5 font-normal">
                        Принудительно устанавливать ДП и ДС вибрации
                    </Label>
                    <p
                        id={id + '-hint'}
                        className="text-gray-70 mt-2 max-w-[42rem] text-sm leading-5"
                    >
                        При запуске диагностики ДИЭС добавит в конфигурацию агрегата недостающие
                        параметры и состояния вибрации. При выходе флажок снимется. Изменения
                        конфигурации сохранятся.
                    </p>
                </div>
            </div>
        </fieldset>
    )
}
