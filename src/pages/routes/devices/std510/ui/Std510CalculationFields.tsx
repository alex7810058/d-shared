import {useId} from 'react'

import {cn} from '@/shared/lib/utils'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import {
    routeFunctionFrequencyGroup,
    routeFunctionHeading,
    routeFunctionPair,
    routeFunctionRow,
} from '../../../ui/route-function-layout'
import {
    calculationAverages,
    calculationSignalName,
    type CalculationSignal,
} from '../model/std510-calculation'

const units = [
    {value: 'Accel', label: 'Ускорение(м/c2)'},
    {value: 'Speed', label: 'Скорость(мм/c)'},
    {value: 'Shift', label: 'Перемещение(мкм)'},
]
const signalType = [{value: 'Signal', label: 'Сигнал'}]
const modes = [
    {value: 'Ordinary', label: 'Прямой'},
    {value: 'Rounded', label: 'Огибающая'},
    {value: 'Full', label: 'Полный'},
]
const ignoreSelection = () => undefined

/** Показывает параметры сигнала в порядке DiesSP и оставляет те же поля при переходе к правке. */
export function Std510CalculationFields({
    signal,
    disabled,
    onChange,
    adding = false,
}: {
    signal: CalculationSignal
    disabled: boolean
    onChange: (signal: CalculationSignal) => void
    adding?: boolean
}) {
    const id = useId()
    const full = signal.mode === 'Full'
    const envelope = signal.mode === 'Rounded'
    const rows = [
        {
            key: 'upperFreq',
            label: 'Верхняя частота:',
            presets: envelope ? [200, 500, 1000] : [1000],
            unit: 'Гц',
        },
        {key: 'size', label: 'Длина реализации:', presets: [8192], locked: full},
        {
            key: 'filterFreq',
            label: 'Частота фильтра:',
            presets: [6300, 8000, 10000],
            unit: 'Гц',
            locked: !envelope,
        },
        {key: 'avgCount', label: 'Число усреднений:', presets: calculationAverages, locked: full},
    ] as const
    const [upperFrequency, size, filterFrequency, average] = rows
    function numericField(row: (typeof rows)[number]) {
        const {key, label, presets} = row
        const exact = signal[key] ?? Number.NaN
        const preset = Number.isFinite(exact)
            ? (presets.find((value) => value >= exact) ?? presets.at(-1))
            : undefined
        const locked = disabled || ('locked' in row && row.locked)
        const setValue = (value: number) =>
            onChange({
                ...signal,
                [key]: key === 'avgCount' && !Number.isFinite(value) ? undefined : value,
            })
        return (
            <div className={routeFunctionRow}>
                <label htmlFor={`${id}-${key}`}>{label}</label>
                <div className={routeFunctionPair}>
                    <SelectField
                        aria-label={label}
                        className="w-full min-w-0"
                        disabled={locked}
                        value={String(preset ?? '')}
                        placeholder="—"
                        onValueChange={(value) => setValue(value ? Number(value) : Number.NaN)}
                        options={presets.map((value) => ({
                            value: String(value),
                            label: 'unit' in row ? `${value} ${row.unit}` : String(value),
                        }))}
                    />
                    <Input
                        id={`${id}-${key}`}
                        type="number"
                        min={key === 'filterFreq' ? 0 : 1}
                        step={key === 'filterFreq' ? 'any' : 1}
                        disabled={locked}
                        value={Number.isFinite(exact) ? exact : ''}
                        onChange={(event) => setValue(event.currentTarget.valueAsNumber)}
                    />
                </div>
            </div>
        )
    }
    return (
        <section className="space-y-3" aria-label="Функция расчета">
            <h2 id={`${id}-heading`} className={routeFunctionHeading}>
                {adding
                    ? 'Введите параметры для добавляемой функции'
                    : 'Параметры функции расчета.'}
            </h2>
            <fieldset
                disabled={disabled}
                aria-labelledby={`${id}-heading`}
                className="min-w-0 space-y-3"
            >
                <div className={routeFunctionRow}>
                    <label htmlFor={`${id}-name`}>Имя в маршруте :</label>
                    <Input id={`${id}-name`} readOnly value={calculationSignalName(signal)} />
                </div>
                <div className={routeFunctionRow}>
                    <label htmlFor={`${id}-type`}>Тип</label>
                    <SelectField
                        id={`${id}-type`}
                        className="w-full min-w-0"
                        disabled
                        value={signal.inputKind}
                        options={signalType}
                        onValueChange={ignoreSelection}
                    />
                </div>
                <div className={routeFunctionRow}>
                    <label htmlFor={`${id}-mode`}>Режим</label>
                    <SelectField
                        id={`${id}-mode`}
                        className="w-full min-w-0"
                        disabled
                        value={signal.mode}
                        selectedLabel={
                            modes.find(({value}) => value === signal.mode)?.label ?? signal.mode
                        }
                        options={modes}
                        onValueChange={ignoreSelection}
                    />
                </div>
                <fieldset
                    aria-label="Единицы измерения и частоты"
                    className={cn(
                        routeFunctionFrequencyGroup,
                        '-mx-3 border-0 ring-1 ring-gray-10',
                    )}
                >
                    <div className={routeFunctionRow}>
                        <label htmlFor={`${id}-units`}>Единицы измер.:</label>
                        <SelectField
                            id={`${id}-units`}
                            className="w-full min-w-0"
                            disabled={disabled || full}
                            value={signal.units}
                            onValueChange={(value) => onChange({...signal, units: value})}
                            options={
                                units.some(({value}) => value === signal.units)
                                    ? units
                                    : [...units, {value: signal.units, label: signal.units}]
                            }
                        />
                    </div>
                    <div className={routeFunctionRow}>
                        <div className={cn(routeFunctionPair, '@md:col-start-2')}>
                            <span className="col-start-2">Точное значение:</span>
                        </div>
                    </div>
                    {numericField(upperFrequency)}
                    {numericField(filterFrequency)}
                </fieldset>
                {numericField(size)}
                {numericField(average)}
                <div className={routeFunctionRow}>
                    <label htmlFor={`${id}-comment`}>Комментарий:</label>
                    <Input
                        id={`${id}-comment`}
                        value={signal.comment ?? ''}
                        onChange={(event) => onChange({...signal, comment: event.target.value})}
                    />
                </div>
            </fieldset>
        </section>
    )
}
