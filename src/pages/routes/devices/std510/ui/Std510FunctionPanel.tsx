import {useEffect, useId} from 'react'
import {Controller, useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import {DataState} from '@/shared/ui/data-state'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import type {RouteItem} from '../../../model/types'
import {FulcrumSelector} from '../../../ui/FulcrumSelector'
import {RouteFunctionNameFields} from '../../../ui/RouteFunctionNameFields'
import {directionLabel} from '../../../utils/utils'
import {
    newStd510FormFields,
    readStd510FormFields,
    std510Directions,
    std510FrequencyChoices,
    std510Modes,
    std510Sizes,
    std510Units,
    type Std510FormFields,
} from '../model/std510-form'
import {std510StandardName} from '../model/std510-names'

interface Props {
    formId?: string
    formRef?: (element: HTMLFormElement | null) => void
    item: RouteItem | null
    templateItem?: RouteItem | null
    mode: 'view' | 'add' | 'edit'
    busy: boolean
    fulcrums: number[]
    initialContext?: Pick<Std510FormFields, 'fulcrumNo' | 'direction'>
    onSubmit: (fields: Std510FormFields) => void
    onDirtyChange?: (dirty: boolean) => void
    draftFields?: Std510FormFields
    onDraftChange?: (fields: Std510FormFields, initial: Std510FormFields) => void
}

const parameterRow = 'grid min-w-0 items-center gap-x-4 gap-y-1 text-sm @md:grid-cols-[2fr_3fr]'
const unitsLabels = {Accel: 'Ускорение, м/с²', Speed: 'Скорость, мм/с'}
const modeLabels = {Ordinary: 'Нет', Rounded: 'Огибающая'}
const frequencyLabel = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 3,
})

type ChoiceField = Exclude<
    keyof Std510FormFields,
    'fulcrumNo' | 'customRouteName' | 'comment' | 'warnLimit' | 'alarmLimit'
>

/** Показывает параметры функции СТД-510 и готовит одно изменение для предпросмотра. */
export function Std510FunctionPanel({
    formId,
    formRef,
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
}: Props) {
    const id = useId()
    const readOnly = mode === 'view'
    const adding = mode === 'add'
    const template = adding && templateItem ? readStd510FormFields(templateItem) : null
    const initial = adding
        ? {
              ...newStd510FormFields(fulcrums[0] ?? 0),
              ...template,
              ...(template?.mode === 'Ordinary' && template.units === 'Accel'
                  ? {filterFreq: 0}
                  : {}),
              customRouteName: null,
              comment: '',
              ...initialContext,
          }
        : item && readStd510FormFields(item)
    const {control, getValues, handleSubmit, setValue, formState} = useForm<Std510FormFields>({
        values: draftFields ?? (initial || newStd510FormFields(0)),
    })
    const dirty = formState.isDirty
    useEffect(() => {
        onDirtyChange?.(dirty)
    }, [dirty, onDirtyChange])
    const [selectedMode, selectedUnits, comment, fulcrumNo, upperFreq, filterFreq] = useWatch({
        control,
        name: ['mode', 'units', 'comment', 'fulcrumNo', 'upperFreq', 'filterFreq'],
    })
    const point = {fulcrumNo, mode: selectedMode, upperFreq, filterFreq}
    const standardName = std510StandardName(point)
    const frequencies = std510FrequencyChoices(selectedMode, selectedUnits)
    const fixedEnvelope = selectedMode === 'Rounded'

    function updateMode(nextMode: Std510FormFields['mode'], nextUnits: Std510FormFields['units']) {
        const units = nextMode === 'Rounded' ? 'Accel' : nextUnits
        const allowed = std510FrequencyChoices(nextMode, units)
        const options = {shouldDirty: true}
        setValue('mode', nextMode, options)
        setValue('units', units, options)
        setValue('upperFreq', allowed.upper[0]!, options)
        const currentFilter = getValues('filterFreq')
        // Legacy сохраняет нижнюю частоту при включении выбора для скорости.
        const lower =
            nextMode === 'Ordinary' && units === 'Speed' && allowed.lower.includes(currentFilter)
                ? currentFilter
                : allowed.lower[0]!
        setValue('filterFreq', lower, options)
    }

    function select<TName extends ChoiceField>(
        name: TName,
        label: string,
        choices: readonly Std510FormFields[TName][],
        locked = false,
        optionLabel = (value: Std510FormFields[TName]) => String(value),
    ) {
        return (
            <Controller
                name={name}
                control={control}
                render={({field}) => (
                    <label htmlFor={id + name} className={parameterRow}>
                        {label}
                        <SelectField
                            id={id + name}
                            aria-label={label}
                            value={String(field.value)}
                            disabled={busy || readOnly || locked}
                            options={[...new Set([...choices, field.value])].map((value) => ({
                                value: String(value),
                                label: optionLabel(value),
                                disabled: !choices.includes(value),
                            }))}
                            placeholder="Нет доступных значений"
                            className="w-full min-w-0"
                            onValueChange={(value) => {
                                if (name === 'mode') {
                                    updateMode(value as Std510FormFields['mode'], selectedUnits)
                                } else if (name === 'units') {
                                    updateMode(selectedMode, value as Std510FormFields['units'])
                                } else if (typeof field.value === 'number') {
                                    field.onChange(Number(value))
                                } else if (typeof field.value === 'boolean') {
                                    field.onChange(value === 'true')
                                } else {
                                    field.onChange(value)
                                }
                                if (!adding && !readOnly && initial)
                                    onDraftChange?.(getValues(), initial)
                            }}
                        />
                    </label>
                )}
            />
        )
    }

    if (!initial) {
        return (
            <div className="p-4">
                <DataState
                    title={
                        item
                            ? 'Параметры функции не поддерживаются редактором СТД-510'
                            : 'Выберите функцию'
                    }
                />
            </div>
        )
    }

    return (
        <form
            id={formId}
            ref={formRef}
            aria-label={adding ? 'Добавить функцию СТД-510' : 'Параметры функции СТД-510'}
            noValidate
            onSubmit={handleSubmit(
                (fields) => {
                    if (!readOnly && !busy) onSubmit(fields)
                },
                () => {
                    toast.warning('Введите положительный целый номер опоры.')
                },
            )}
            className="@container max-w-180 space-y-3 p-5"
        >
            <h2 className="text-lg font-semibold">
                {adding ? 'Добавить функцию измерения' : 'Параметры функции СТД-510'}
            </h2>
            <fieldset disabled={busy} className="grid min-w-0 gap-2">
                <Controller
                    name="fulcrumNo"
                    control={control}
                    rules={{validate: (value) => Number.isSafeInteger(value) && value > 0}}
                    render={({field, fieldState}) => (
                        <div className={parameterRow}>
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
                {select(
                    'direction',
                    'Направление измерения',
                    std510Directions,
                    !adding,
                    directionLabel,
                )}
                <Controller
                    name="customRouteName"
                    control={control}
                    render={({field}) => (
                        <RouteFunctionNameFields
                            rowClassName={parameterRow}
                            analyzerName={null}
                            showAnalyzer={false}
                            routeName={{
                                readOnly,
                                value: field.value ?? standardName ?? '',
                                onBlur: field.onBlur,
                                onChange: (event) => {
                                    field.onChange(event.target.value)
                                    if (!adding && !readOnly && initial)
                                        onDraftChange?.(getValues(), initial)
                                },
                            }}
                        />
                    )}
                />
                <div className={parameterRow}>
                    <span>Тип данных</span>
                    <span>Сигнал</span>
                </div>
                {select('mode', 'Режим снятия', std510Modes, false, (value) => modeLabels[value])}
                {select(
                    'units',
                    'Единицы вычисления',
                    std510Units,
                    fixedEnvelope,
                    (value) => unitsLabels[value],
                )}
                {select(
                    'upperFreq',
                    'Верхняя частота диапазона',
                    frequencies.upper,
                    fixedEnvelope,
                    (value) => `${frequencyLabel.format(value / 1000)} кГц`,
                )}
                {select(
                    'filterFreq',
                    'Нижняя частота диапазона',
                    frequencies.lower,
                    frequencies.lower.length === 1,
                    // Legacy показывает 0 Гц в огибающей, а в параметры записывает 20 Гц.
                    (value) => `${frequencyLabel.format(fixedEnvelope ? 0 : value)} Гц`,
                )}
                {select('size', 'Длина реализации', std510Sizes)}
                {select('synchronized', 'Синхронизация', [false, true], false, (value) =>
                    value ? 'Вкл.' : 'Откл.',
                )}
                <label htmlFor={id + 'comment'} className={parameterRow}>
                    Комментарий к выбору частоты
                    <Input id={id + 'comment'} readOnly value={comment} />
                </label>
            </fieldset>
        </form>
    )
}
