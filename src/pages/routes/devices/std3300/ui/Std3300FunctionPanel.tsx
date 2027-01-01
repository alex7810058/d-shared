import {useEffect, useId} from 'react'
import {Controller, useForm, useWatch} from 'react-hook-form'

import {DataState} from '@/shared/ui/data-state'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import type {RouteItem} from '../../../model/types'
import {RouteFunctionNameFields} from '../../../ui/RouteFunctionNameFields'
import {directionLabel, std3300RouteName, unwrap} from '../../../utils/utils'
import type {Std3300KindChange} from '../hooks/useStd3300KindChange'
import {
    hidesStd3300Frequencies,
    isConvertedStd3300Function,
    isStd3300Amplitude,
    newStd3300FormFields,
    readStd3300FormFields,
    selectStd3300ScalarMode,
    std3300Averages,
    std3300DefaultLimits,
    std3300Directions,
    std3300Inputs,
    std3300Kinds,
    std3300LowerFreq,
    std3300ScalarModes,
    std3300ScalarUnits,
    std3300SignalUnits,
    std3300Sizes,
    std3300Sync,
    std3300UpperFreq,
    std3300ValueTypes,
    type Std3300FormFields,
} from '../model/std3300-form'
import {std3300AnalyzerName} from '../model/std3300-names'

interface Props {
    formId?: string
    item: RouteItem | null
    templateItem?: RouteItem | null
    mode: 'view' | 'add' | 'edit'
    busy: boolean
    fulcrums: number[]
    initialContext?: Pick<Std3300FormFields, 'fulcrumNo' | 'direction'>
    onSubmit: (fields: Std3300FormFields) => void
    onDirtyChange?: (dirty: boolean) => void
    draftFields?: Std3300FormFields
    onDraftChange?: (fields: Std3300FormFields) => void
    kindChange?: Std3300KindChange
    showKindOnly?: boolean
    usedChannels?: number
    routeItems?: readonly RouteItem[]
    storedAnalyzerName?: string
    hideNames?: boolean
}

const row = 'grid min-w-0 items-center gap-x-4 gap-y-1 text-sm @md:grid-cols-[2fr_3fr]'
const kindLabels = {Signal: 'СИГНАЛ', Scalar: 'ПАРАМЕТР'}
const modeLabels = {
    Ordinary: 'ПРЯМОЙ',
    Rounded: 'ОГИБАЮЩАЯ',
    WaveRms: 'СКЗ (волна)',
    WavePeak: 'Пик (волна)',
    WavePeakToPeak: 'Размах (волна)',
    AbsoluteRms: 'СКЗ (абсолют.)',
    AbsolutePeak: 'Пик (абсолют.)',
    AbsolutePeakToPeak: 'Размах (абсолют.)',
    PeakFactor: 'Пик-Фактор (волна)',
    Excess: 'Эксцесс (волна)',
    Asymmetry: 'Асимметрия (волна)',
    Frequency: 'Частота (вращения)',
    Phase: 'Фаза',
}
const unitLabels = {
    Accel: 'Ускорение(м/c2)',
    Speed: 'Скорость(мм/c)',
    Shift: 'Перемещение(мкм)',
    Mv: 'мВ',
    G: 'Ускорение(g)',
    Unknown: 'Без единиц',
}
const inputs = {
    PlugAndPlay: 'P&P(авто)',
    Accel: 'м/с2',
    Speed: 'м/с',
    Shift: 'мкм',
    Mv: 'мВ',
    G: 'g',
}
const valueLabels = {
    Rms: 'СКЗ (среднеквадратичное значение сигнала',
    Peak: 'Пик (пиковое значение сигнала)',
    PeakToPeak: 'Пик-Пик (размах сигнала)',
}
const syncLabels = {Free: 'Свободный запуск', Falling: 'По спаду', Rising: 'По фронту'}
type SelectName = Exclude<
    keyof Std3300FormFields,
    'frequencyComment' | 'warnLimit' | 'alarmLimit' | 'customRouteName' | 'legacySynchField'
>
const limitLabels = [
    ['warnLimit', 'Нижняя (предупредительная)'],
    ['alarmLimit', 'Верхняя (аварийная)'],
] as const

/** Показывает зависимые поля СТД-3300 для ручного добавления и правки. */
export function Std3300FunctionPanel({
    formId,
    item,
    templateItem,
    mode,
    busy,
    fulcrums,
    initialContext,
    onSubmit,
    onDirtyChange,
    draftFields,
    onDraftChange,
    kindChange,
    showKindOnly = false,
    usedChannels,
    routeItems,
    storedAnalyzerName,
    hideNames = false,
}: Props) {
    const id = useId()
    const adding = mode === 'add'
    const readOnly = mode === 'view'
    const initial = adding
        ? {
              ...newStd3300FormFields(fulcrums[0] ?? 1),
              ...(templateItem && readStd3300FormFields(templateItem)),
              frequencyComment: '',
              customRouteName: null,
              legacySynchField: null,
              ...initialContext,
          }
        : item && readStd3300FormFields(item)
    const values = draftFields ?? (initial || newStd3300FormFields(0))
    const {control, getValues, handleSubmit, setValue, formState} = useForm<Std3300FormFields>({
        values,
    })
    const currentFields = {...values, ...useWatch({control})}
    const fields = kindChange?.fields ?? currentFields
    const fieldsBusy = kindChange?.active ? !kindChange.canEditFields : busy
    const {isDirty} = formState
    useEffect(() => {
        onDirtyChange?.(isDirty)
    }, [isDirty, onDirtyChange])
    if (!initial)
        return (
            <DataState
                title={
                    item
                        ? 'Параметры функции не поддерживаются редактором СТД-3300'
                        : 'Выберите функцию'
                }
            />
        )

    const scalar = (kindChange?.target?.kind ?? fields.inputKind) === 'Scalar'
    const effectiveMode = kindChange?.targetMode ?? fields.mode
    const amplitude = isStd3300Amplitude(effectiveMode)
    const body = item && (unwrap(item.measurementConfig)?.body ?? item.measurementConfig)
    const converted = !adding && isConvertedStd3300Function(body ?? undefined)
    // Унаследованная функция получает настройки СТД-3300 за одну запись, как при добавлении.
    const editAsNew = adding || converted
    const changingMode = !editAsNew && !kindChange?.active && initial.mode !== fields.mode
    const changedParameters = (Object.keys(initial) as Array<keyof Std3300FormFields>).some(
        (name) => name !== 'mode' && fields[name] !== initial[name],
    )
    const standardName = std3300RouteName(fields)
    const analyzerName =
        storedAnalyzerName ??
        std3300AnalyzerName(
            {
                id: adding ? undefined : item?.id,
                fulcrumNo: fields.fulcrumNo,
                direction: fields.direction,
                inputKind: kindChange?.target?.kind ?? fields.inputKind,
                legacyDirectionField: adding ? undefined : body?.legacyDirectionField,
            },
            usedChannels,
            routeItems,
        )

    function update(next: Std3300FormFields) {
        if (kindChange?.active) {
            if (!readOnly) kindChange.editFields(next)
            return
        }
        for (const key of Object.keys(next) as (keyof Std3300FormFields)[])
            if (fields[key] !== next[key]) setValue(key, next[key], {shouldDirty: true})
        if (!adding) onDraftChange?.(next)
    }

    function select<T extends SelectName>(
        name: T,
        label: string,
        options: readonly Std3300FormFields[T][],
        settings: {
            locked?: boolean
            optionLabel?: (value: NonNullable<Std3300FormFields[T]>) => string
            change?: (value: Std3300FormFields[T]) => void
        } = {},
    ) {
        const optionLabel = settings.optionLabel ?? String
        const kindSelector = !editAsNew && name === 'inputKind' && kindChange?.available
        const modeSelector = name === 'mode' && kindChange?.target?.kind === 'Scalar'
        const shown =
            name === 'inputKind' && kindChange?.target
                ? kindChange.target.kind
                : name === 'mode'
                  ? effectiveMode
                  : fields[name]
        return (
            <Controller
                name={name}
                control={control}
                render={({field}) => (
                    <label
                        htmlFor={id + name}
                        className={row}
                        title={
                            name === 'inputKind' && !editAsNew && !kindSelector
                                ? 'Смена типа данных недоступна.'
                                : undefined
                        }
                    >
                        {label}
                        <SelectField
                            id={id + name}
                            aria-label={label}
                            value={shown === null ? '' : String(shown)}
                            disabled={
                                kindSelector || modeSelector
                                    ? kindChange.blocked || kindChange.busy || kindChange.recovery
                                    : readOnly ||
                                      fieldsBusy ||
                                      settings.locked ||
                                      (changingMode && name !== 'mode') ||
                                      options.length <= 1
                            }
                            options={[...new Set([...options, shown])]
                                .filter(
                                    (value) =>
                                        value !== null &&
                                        (name !== 'fulcrumNo' || Number(value) > 0),
                                )
                                .map((value) => ({
                                    value: String(value),
                                    label: optionLabel(value as NonNullable<Std3300FormFields[T]>),
                                    disabled: !options.some((option) => option === value),
                                }))}
                            placeholder="Нет значения"
                            className="w-full min-w-0"
                            onValueChange={(text) => {
                                const next = options.find((value) => String(value) === text)
                                if (next === undefined) return
                                if (settings.change) settings.change(next)
                                else if (kindChange?.active) update({...fields, [name]: next})
                                else {
                                    field.onChange(next)
                                    if (!adding) onDraftChange?.(getValues())
                                }
                            }}
                        />
                    </label>
                )}
            />
        )
    }

    if (showKindOnly && kindChange) {
        return (
            <div className="@container max-w-180">
                {select('inputKind', 'Тип данных:', std3300Kinds, {
                    optionLabel: (value) => kindLabels[value],
                    change: kindChange.changeKind,
                })}
            </div>
        )
    }

    return (
        <form
            id={formId}
            tabIndex={-1}
            aria-label={adding ? 'Добавить функцию СТД-3300' : 'Параметры функции СТД-3300'}
            onSubmit={handleSubmit((value) => {
                if (
                    adding &&
                    !busy &&
                    Number.isInteger(value.fulcrumNo) &&
                    value.fulcrumNo >= 1 &&
                    value.fulcrumNo <= 1000
                )
                    onSubmit(value)
            })}
            className="@container max-w-180 space-y-3 p-5"
        >
            <h2 className="text-lg font-semibold">
                {adding ? 'Добавить функцию измерения' : 'Параметры функции измерения.'}
            </h2>
            <fieldset
                disabled={fieldsBusy && (adding || !kindChange?.available)}
                className="grid min-w-0 gap-2"
            >
                {adding && (
                    <Controller
                        name="fulcrumNo"
                        control={control}
                        rules={{required: true, min: 1, max: 1000, validate: Number.isInteger}}
                        render={({field}) => (
                            <label className={row} htmlFor={id + 'fulcrumNo'}>
                                Номер опоры
                                <Input
                                    {...field}
                                    id={id + 'fulcrumNo'}
                                    type="number"
                                    min={1}
                                    max={1000}
                                    step={1}
                                    onChange={(event) =>
                                        field.onChange(
                                            event.target.value === ''
                                                ? ''
                                                : event.target.valueAsNumber,
                                        )
                                    }
                                />
                            </label>
                        )}
                    />
                )}
                {adding &&
                    select('direction', 'Направление', std3300Directions, {
                        optionLabel: directionLabel,
                    })}
                {!hideNames && (
                    <RouteFunctionNameFields
                        rowClassName={row}
                        analyzerName={analyzerName}
                        routeName={{
                            readOnly: readOnly || changingMode,
                            disabled: fieldsBusy,
                            value:
                                kindChange?.pendingRouteName ??
                                fields.customRouteName ??
                                standardName ??
                                '',
                            onChange: (event) =>
                                update({...fields, customRouteName: event.target.value}),
                        }}
                    />
                )}
                {select(
                    'inputKind',
                    'Тип данных:',
                    editAsNew || kindChange?.available ? std3300Kinds : [initial.inputKind],
                    {
                        optionLabel: (value) => kindLabels[value],
                        change: (kind) => {
                            if (!editAsNew) {
                                kindChange?.changeKind(kind)
                                return
                            }
                            const next =
                                kind === 'Scalar'
                                    ? selectStd3300ScalarMode(fields, 'WaveRms')
                                    : {
                                          ...newStd3300FormFields(fields.fulcrumNo),
                                          direction: fields.direction,
                                      }
                            update(
                                converted
                                    ? {
                                          ...next,
                                          customRouteName: fields.customRouteName,
                                          frequencyComment: fields.frequencyComment,
                                      }
                                    : next,
                            )
                        },
                    },
                )}
                {select('mode', 'Режим снятия:', scalar ? std3300ScalarModes : [effectiveMode], {
                    locked: !scalar || (!editAsNew && !changingMode && changedParameters),
                    optionLabel: (value) => modeLabels[value],
                    change: (next) => {
                        if (next === 'Ordinary' || next === 'Rounded') return
                        if (kindChange?.target) {
                            kindChange.changeMode(next)
                            return
                        }
                        update(
                            next === initial.mode && !editAsNew
                                ? initial
                                : selectStd3300ScalarMode(editAsNew ? fields : initial, next),
                        )
                    },
                })}
                {!scalar &&
                    select('input', 'Вход датчика:', std3300Inputs, {
                        optionLabel: (value) => inputs[value],
                        change: (input) =>
                            update({
                                ...fields,
                                input,
                                ...(input === 'Mv' ? {units: 'Mv'} : {}),
                            }),
                    })}
                <fieldset
                    aria-label="Единицы и уставки"
                    className="border-gray-10 grid min-w-0 gap-2 rounded-sm border p-3"
                >
                    {(!scalar || amplitude) &&
                        select(
                            'units',
                            'Единицы вычисл.:',
                            scalar ? std3300ScalarUnits : std3300SignalUnits,
                            {
                                optionLabel: (value) => unitLabels[value],
                                locked: fields.input === 'Mv',
                                change: (units) =>
                                    update({...fields, units, ...std3300DefaultLimits(units)}),
                            },
                        )}
                    {limitLabels.map(([name, label]) => (
                        <Controller
                            key={name}
                            name={name}
                            control={control}
                            rules={{min: 0}}
                            render={({field}) => (
                                <label htmlFor={id + name} className={row}>
                                    {label}
                                    <Input
                                        id={id + name}
                                        type="number"
                                        step="any"
                                        min={0}
                                        readOnly={readOnly}
                                        disabled={fieldsBusy || changingMode}
                                        value={fields[name] ?? ''}
                                        onBlur={field.onBlur}
                                        onChange={(event) => {
                                            const value = event.target.valueAsNumber
                                            const next = Number.isFinite(value) ? value : null
                                            if (next !== null && next < 0) return
                                            if (kindChange?.active) {
                                                update({...fields, [name]: next})
                                                return
                                            }
                                            field.onChange(next)
                                            if (!adding)
                                                onDraftChange?.({...getValues(), [name]: next})
                                        }}
                                    />
                                </label>
                            )}
                        />
                    ))}
                </fieldset>
                {!scalar &&
                    select('signalValueType', 'Тип вычислений:', std3300ValueTypes, {
                        optionLabel: (value) => valueLabels[value],
                    })}
                {!scalar &&
                    select('synchronization', 'Синхронизация:', std3300Sync, {
                        optionLabel: (value) => syncLabels[value],
                    })}
                {!hidesStd3300Frequencies(effectiveMode) &&
                    select('filterFreq', 'Нижняя частота диапазона:', std3300LowerFreq, {
                        locked: scalar && !amplitude,
                        optionLabel: (value) => `${value} Гц`,
                    })}
                {(!scalar || amplitude) &&
                    select('upperFreq', 'Верхняя частота диапазона:', std3300UpperFreq, {
                        optionLabel: (value) => {
                            if (value < 1000) return `${value} Гц`
                            const kiloHertz = value / 1000
                            return `${value % 100 === 0 ? kiloHertz.toFixed(1) : kiloHertz} кГц`
                        },
                    })}
                {!scalar && select('size', 'Длина реализации:', std3300Sizes)}
                {!scalar &&
                    select('avgCount', 'Число усреднений:', std3300Averages, {
                        optionLabel: (value) => (value === 0 ? 'Нет' : String(value)),
                    })}
                {!hideNames && (
                    <label className={row} htmlFor={id + 'comment'}>
                        Комментарий
                        <Input id={id + 'comment'} readOnly value={fields.frequencyComment} />
                    </label>
                )}
            </fieldset>
            {!readOnly && scalar && !amplitude && !hidesStd3300Frequencies(effectiveMode) && (
                <p className="text-ink-muted text-sm">
                    Для этого режима доступна полоса от 2 до 1000 Гц.
                </p>
            )}
            {changingMode && (
                <p className="text-ink-muted text-sm">
                    Сначала сохраните смену режима. Остальные поля можно настроить после сохранения.
                </p>
            )}
            {!editAsNew && !kindChange?.active && scalar && !changingMode && changedParameters && (
                <p className="text-ink-muted text-sm">
                    Чтобы сменить режим, сначала сохраните текущие изменения.
                </p>
            )}
        </form>
    )
}
