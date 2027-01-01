import {useEffect, useId} from 'react'
import {Controller, useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import {DataState} from '@/shared/ui/data-state'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import type {RouteItem} from '../../../model/types'
import {FulcrumSelector} from '../../../ui/FulcrumSelector'
import {RouteFunctionNameFields} from '../../../ui/RouteFunctionNameFields'
import {directionLabel, unwrap} from '../../../utils/utils'
import {
    changeFalconProfile,
    falconChoices,
    falconDefaultLimits,
    falconDirections,
    falconHighPass,
    falconKinds,
    falconSync,
    falconVibrationKinds,
    newFalconFormFields,
    readFalconFormFields,
    type FalconFormFields,
} from '../model/falcon-form'
import {
    falconAnalyzerName,
    falconStandardName,
    storedFalconAnalyzerName,
} from '../model/falcon-names'

interface Props {
    formId?: string
    formRef?: (element: HTMLFormElement | null) => void
    item: RouteItem | null
    templateItem?: RouteItem | null
    mode: 'view' | 'add' | 'edit'
    busy: boolean
    fulcrums: number[]
    addIdentity?: string
    initialContext?: Pick<FalconFormFields, 'fulcrumNo' | 'direction'>
    onSubmit: (fields: FalconFormFields) => void
    onDirtyChange?: (dirty: boolean) => void
    draftFields?: FalconFormFields
    onDraftChange?: (fields: FalconFormFields, initial: FalconFormFields) => void
}

const row = 'grid min-w-0 items-center gap-x-4 gap-y-1 text-sm @md:grid-cols-[2fr_3fr]'
const kindLabels = {Spectrum: 'Спектр', Signal: 'Сигнал', Scalar: 'Скаляр'}
const modeLabels = {
    Ordinary: 'Прямой',
    Rounded: 'Огибающая',
    Bearing: 'Дефект подшипника',
    Rms: 'Вибрация',
    Temp: 'Температура',
}
const sensorLabels = {
    1: 'Акселерометр',
    2: 'Акселерометр (AC)',
    3: 'Датчик виброскорости',
    5: 'Проксиметр (AC)',
    7: 'Пирометр',
}
const unitLabels = {
    Accel: 'Виброускорение, м/с²',
    Speed: 'Виброскорость, мм/с',
    Shift: 'Виброперемещение, мкм',
    Celsius: 'Температура, °C',
    Defect: 'Дефект, Def',
}
const sensorUnits = {1: 'Accel', 2: 'Accel', 3: 'Speed', 5: 'Shift', 7: 'Celsius'} as const
const vibrationLabels = {0: 'СКЗ', 1: 'Пик', 2: 'Размах'}
const envelopeFrequencyLabels: Record<number, string> = {
    19: '19,53',
    39: '39,06',
    78: '78,12',
    156: '156,25',
    312: '312,5',
}

function upperFrequencyLabel(value: number, envelope: boolean) {
    if (envelope) return `${envelopeFrequencyLabels[value] ?? value} Гц`
    if (value >= 1000) return `${String(value / 1000).replace('.', ',')} кГц`
    return `${value} Гц`
}

type ChoiceField = Exclude<
    keyof FalconFormFields,
    'fulcrumNo' | 'customRouteName' | 'comment' | 'warnLimit' | 'alarmLimit'
>

/** Показывает параметры Falcon и передаёт одно изменение на серверный предпросмотр. */
export function FalconFunctionPanel({
    formId,
    formRef,
    item,
    templateItem,
    mode,
    busy,
    fulcrums,
    addIdentity,
    initialContext,
    onSubmit,
    onDirtyChange,
    draftFields,
    onDraftChange,
}: Props) {
    const id = useId()
    const readOnly = mode === 'view'
    const adding = mode === 'add'
    const initial = adding
        ? {
              ...newFalconFormFields(fulcrums[0] ?? 0),
              ...(templateItem && readFalconFormFields(templateItem)),
              customRouteName: null,
              comment: '',
              ...initialContext,
          }
        : item && readFalconFormFields(item)
    const initialValues =
        adding && initial?.inputKind === 'Signal'
            ? {...initial, avgCount: 1}
            : initial || newFalconFormFields(0)
    const values = draftFields ?? initialValues
    const {control, getValues, handleSubmit, setValue, formState} = useForm<FalconFormFields>({
        values,
    })
    const fields = {...values, ...useWatch({control})}
    const dirty = formState.isDirty
    useEffect(() => {
        onDirtyChange?.(dirty)
    }, [dirty, onDirtyChange])
    const choices = falconChoices(fields)
    const envelope = choices.filterFreq.length > 0
    const scalar = fields.inputKind === 'Scalar'
    const analyzerName = adding
        ? falconAnalyzerName(fields, addIdentity)
        : item &&
          storedFalconAnalyzerName(
              fields,
              unwrap(item.measurementConfig)?.body ?? item.measurementConfig,
          )

    function publishDraft() {
        if (!adding && !readOnly) onDraftChange?.(getValues(), initialValues)
    }

    function update(next: FalconFormFields) {
        for (const key of Object.keys(next) as (keyof FalconFormFields)[])
            if (fields[key] !== next[key]) setValue(key, next[key], {shouldDirty: true})
        publishDraft()
    }

    function select<TName extends ChoiceField>(
        name: TName,
        label: string | {ariaLabel: string; showLockedValue?: boolean},
        options: readonly FalconFormFields[TName][],
        locked = false,
        optionLabel = (value: FalconFormFields[TName]) => String(value),
        change?: (value: FalconFormFields[TName]) => void,
    ) {
        const unavailable = locked || options.length === 0
        const showLockedValue = typeof label !== 'string' && label.showLockedValue
        const fieldId = id + name
        const fieldControl = (
            <Controller
                name={name}
                control={control}
                render={({field}) => (
                    <SelectField
                        id={fieldId}
                        aria-label={typeof label === 'string' ? label : label.ariaLabel}
                        value={unavailable ? '' : String(field.value)}
                        disabled={busy || readOnly || unavailable || options.length === 1}
                        options={
                            unavailable
                                ? []
                                : [...new Set([...options, field.value])].map((value) => ({
                                      value: String(value),
                                      label: optionLabel(value),
                                      disabled: !options.includes(value),
                                  }))
                        }
                        placeholder={unavailable ? '—' : 'Нет доступных значений'}
                        selectedLabel={
                            unavailable && showLockedValue ? optionLabel(field.value) : undefined
                        }
                        className="w-full min-w-0"
                        onValueChange={(text) => {
                            if (unavailable) return
                            const next = options.find((value) => String(value) === text)
                            if (next === undefined) return
                            if (change) change(next)
                            else {
                                field.onChange(next)
                                publishDraft()
                            }
                        }}
                    />
                )}
            />
        )
        return typeof label === 'string' ? (
            <label htmlFor={fieldId} className={row}>
                {label}
                {fieldControl}
            </label>
        ) : (
            fieldControl
        )
    }

    function limit(name: 'warnLimit' | 'alarmLimit', label: string) {
        return (
            <Controller
                name={name}
                control={control}
                render={({field}) => (
                    <label htmlFor={id + name} className={row}>
                        {label}
                        <Input
                            id={id + name}
                            type="number"
                            step="any"
                            readOnly={readOnly}
                            disabled={!scalar}
                            placeholder={!scalar ? '—' : undefined}
                            value={scalar ? (field.value ?? '') : ''}
                            onBlur={field.onBlur}
                            onChange={(event) => {
                                const value = event.target.valueAsNumber
                                field.onChange(Number.isFinite(value) ? value : null)
                                publishDraft()
                            }}
                        />
                    </label>
                )}
            />
        )
    }

    if (!initial) {
        return (
            <DataState
                title={
                    item
                        ? 'Параметры функции не поддерживаются редактором Falcon'
                        : 'Выберите функцию'
                }
            />
        )
    }

    return (
        <form
            id={formId}
            ref={formRef}
            aria-label={adding ? 'Добавить функцию Falcon' : 'Параметры функции Falcon'}
            noValidate
            onSubmit={handleSubmit(
                (value) => {
                    if (!readOnly && !busy) onSubmit(value)
                },
                () => {
                    toast.warning('Введите положительный целый номер опоры.')
                },
            )}
            className="@container max-w-180 space-y-3 p-5"
        >
            <h2 className="text-lg font-semibold">
                {adding ? 'Добавить функцию измерения' : 'Параметры функции Falcon'}
            </h2>
            {!adding && (
                <p className="text-ink-muted text-sm">
                    Опора {fields.fulcrumNo} · {directionLabel(fields.direction)}
                </p>
            )}
            <fieldset disabled={busy} className="grid min-w-0 gap-2">
                {adding && (
                    <Controller
                        name="fulcrumNo"
                        control={control}
                        rules={{validate: (value) => Number.isSafeInteger(value) && value > 0}}
                        render={({field, fieldState}) => (
                            <div className={row}>
                                <label htmlFor={id + 'fulcrumNo'}>Номер опоры</label>
                                <FulcrumSelector
                                    id={id + 'fulcrumNo'}
                                    value={field.value}
                                    fulcrums={fulcrums}
                                    adding={adding}
                                    disabled={busy || readOnly}
                                    onChange={field.onChange}
                                    onBlur={field.onBlur}
                                    invalid={fieldState.invalid}
                                />
                            </div>
                        )}
                    />
                )}
                {adding &&
                    select('direction', 'Направление', falconDirections, false, directionLabel)}
                <Controller
                    name="customRouteName"
                    control={control}
                    render={({field}) => (
                        <RouteFunctionNameFields
                            rowClassName={row}
                            analyzerName={analyzerName}
                            routeName={{
                                readOnly,
                                value: field.value ?? falconStandardName(fields) ?? '',
                                onBlur: field.onBlur,
                                onChange: (event) => {
                                    field.onChange(event.target.value)
                                    publishDraft()
                                },
                            }}
                        />
                    )}
                />
                {select(
                    'inputKind',
                    'Тип измерения',
                    falconKinds,
                    false,
                    (value) => kindLabels[value],
                    (inputKind) =>
                        update(
                            changeFalconProfile(
                                fields,
                                inputKind,
                                inputKind === 'Scalar' ? 'Bearing' : 'Ordinary',
                                adding,
                            ),
                        ),
                )}
                {select(
                    'mode',
                    'Режим измерения',
                    choices.mode,
                    false,
                    (value) => modeLabels[value],
                    (nextMode) =>
                        update(changeFalconProfile(fields, fields.inputKind, nextMode, adding)),
                )}
                {select(
                    'sensor',
                    'Тип датчика',
                    choices.sensor,
                    false,
                    (value) => sensorLabels[value],
                    (sensor) =>
                        update({
                            ...fields,
                            sensor,
                            units: choices.units.some((unit) => unit === sensorUnits[sensor])
                                ? sensorUnits[sensor]
                                : fields.units,
                        }),
                )}
                <fieldset
                    aria-label="Единицы и уставки"
                    className="border-gray-10 grid min-w-0 gap-2 rounded-sm border p-3"
                >
                    {select(
                        'units',
                        'Единицы измерения',
                        choices.units,
                        false,
                        (value) => unitLabels[value],
                        (units) =>
                            update({
                                ...fields,
                                units,
                                ...(fields.mode === 'Rms'
                                    ? {
                                          ...falconDefaultLimits(fields.mode, units),
                                          upperFreq: units === 'Accel' ? 40000 : 1000,
                                      }
                                    : {}),
                            }),
                    )}
                    {limit('warnLimit', 'Предупредительная уставка')}
                    {limit('alarmLimit', 'Аварийная уставка')}
                </fieldset>
                <fieldset aria-labelledby={`${id}-synchronization`} className={row}>
                    <span id={`${id}-synchronization`}>Синхронизация</span>
                    <div className="grid min-w-0 grid-cols-2 gap-2">
                        {select(
                            'synchronized',
                            {ariaLabel: 'Синхронизация'},
                            falconSync,
                            false,
                            (value) => (value ? 'Синхронизация' : 'Свободный запуск'),
                        )}
                        {select(
                            'vibrationKind',
                            {ariaLabel: 'Вибрационный параметр', showLockedValue: true},
                            falconVibrationKinds,
                            !scalar || fields.mode !== 'Rms',
                            (value) => vibrationLabels[value],
                        )}
                    </div>
                </fieldset>
                <fieldset aria-labelledby={`${id}-frequency-range`} className={row}>
                    <span id={`${id}-frequency-range`}>Частота диапазона</span>
                    <div className="grid min-w-0 grid-cols-2 gap-2">
                        {select(
                            'highPass',
                            {ariaLabel: 'Нижняя частота диапазона', showLockedValue: true},
                            falconHighPass,
                            scalar && fields.mode !== 'Rms',
                            (value) => `${value} Гц`,
                        )}
                        {select(
                            'upperFreq',
                            {ariaLabel: 'Верхняя частота диапазона'},
                            choices.upperFreq,
                            false,
                            (value) => upperFrequencyLabel(value, envelope),
                            (upperFreq) =>
                                update({
                                    ...fields,
                                    upperFreq,
                                    filterFreq: envelope
                                        ? upperFreq < 39
                                            ? 4
                                            : 8
                                        : fields.filterFreq,
                                }),
                        )}
                    </div>
                </fieldset>
                {select(
                    'filterFreq',
                    'Средняя частота 1/3 октавного фильтра',
                    choices.filterFreq,
                    false,
                    (value) => `${value} кГц`,
                )}
                {select('size', 'Длина реализации', choices.size)}
                {select('avgCount', 'Число усреднений', choices.avgCount)}
                {select('overlap', 'Перекрытие', choices.overlap, false, (value) => `${value}%`)}
                <label htmlFor={id + 'comment'} className={row}>
                    Комментарий
                    <Input id={id + 'comment'} readOnly value={fields.comment} />
                </label>
            </fieldset>
        </form>
    )
}
