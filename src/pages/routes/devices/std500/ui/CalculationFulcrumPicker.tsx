import {useId} from 'react'
import {Controller, useForm, useWatch} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'
import {RadioGroup, RadioGroupItem} from '@/shared/ui/radio-group'
import {SelectField} from '@/shared/ui/select-field'

export const calculationFulcrumAddLabel = 'Добавить маршрут опоры'

type Props = {
    loading: boolean
    options: number[]
    disabled: boolean
    busy: boolean
    choose: (number: number) => void
    close: () => void
}
type Fields = {source: 'list' | 'number'; listed: string; manual: number}

/** Показывает настроенные опоры агрегата и даёт указать другой номер вручную. */
export function CalculationFulcrumPicker(props: Props) {
    if (props.loading) return <DataState tone="loading" title="Загрузка опор из конфигурации…" />
    return <FulcrumForm {...props} />
}

function FulcrumForm({options, disabled, busy, choose, close}: Props) {
    const id = useId()
    const form = useForm<Fields>({
        defaultValues: {
            source: options.length ? 'list' : 'number',
            listed: options[0]?.toString() ?? '',
            manual: Number.NaN,
        },
    })
    const source = useWatch({control: form.control, name: 'source'})
    return (
        <form
            noValidate
            aria-label={calculationFulcrumAddLabel}
            className="grid gap-4 p-5"
            onSubmit={form.handleSubmit(({source, listed, manual}) =>
                choose(source === 'list' ? Number(listed) : manual),
            )}
        >
            <h2 className="text-lg font-semibold">{calculationFulcrumAddLabel}</h2>
            <Controller
                name="source"
                control={form.control}
                render={({field}) => (
                    <RadioGroup
                        aria-label="Выбор опоры"
                        disabled={disabled}
                        value={field.value}
                        onValueChange={(value) => {
                            form.clearErrors()
                            field.onChange(value)
                        }}
                    >
                        <div className="flex items-center gap-2">
                            <RadioGroupItem
                                id={id + '-list'}
                                value="list"
                                disabled={!options.length}
                            />
                            <Label htmlFor={id + '-list'}>Выбрать опору</Label>
                        </div>
                        <div className="flex items-start gap-2">
                            <RadioGroupItem id={id + '-number'} value="number" />
                            <Label htmlFor={id + '-number'}>
                                Указать номер опоры (от 1), можно задавать несуществующие в агрегате
                                опоры
                            </Label>
                        </div>
                    </RadioGroup>
                )}
            />
            {source === 'list' ? (
                <Controller
                    control={form.control}
                    name="listed"
                    rules={{
                        validate: (value) => options.includes(Number(value)) || 'Выберите опору.',
                    }}
                    render={({field}) => (
                        <SelectField
                            aria-label="Выбрать опору"
                            value={field.value}
                            onValueChange={field.onChange}
                            disabled={disabled}
                            options={options.map((number) => ({
                                value: String(number),
                                label: 'Опора ' + number,
                            }))}
                        />
                    )}
                />
            ) : (
                <Input
                    aria-label="Номер опоры"
                    type="number"
                    min={1}
                    max={1000}
                    step={1}
                    disabled={disabled}
                    aria-invalid={!!form.formState.errors.manual}
                    {...form.register('manual', {
                        valueAsNumber: true,
                        validate: (value) =>
                            source !== 'number' ||
                            (Number.isInteger(value) && value >= 1 && value <= 1000) ||
                            'Укажите целый номер опоры от 1 до 1000.',
                    })}
                />
            )}
            {(form.formState.errors.manual || form.formState.errors.listed) && (
                <p role="alert" className="text-critical-text text-sm">
                    {form.formState.errors.manual?.message ?? form.formState.errors.listed?.message}
                </p>
            )}
            <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={disabled}>
                    {calculationFulcrumAddLabel}
                </Button>
                <Button type="button" variant="outline" disabled={busy} onClick={close}>
                    Отмена
                </Button>
            </div>
        </form>
    )
}
