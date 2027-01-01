import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {std500AnalyzerPointName, std500FunctionComment} from '../devices/std500/utils/editor-forms'
import {useFunctionForm} from '../hooks/useFunctionForm'
import {normalizeRouteFunctionDisplayName} from '../model/route-function-display-name'
import type {RouteItem, UnitChannel} from '../model/types'
import {
    directionLabel,
    display,
    frequencyKhz,
    functionLabel,
    inputKindLabel,
    std500Identifier,
    std500ModeLabel,
    std500UnitsLabel,
} from '../utils/utils'

const numericFields = [
    ['upperFreq', 'Верхняя частота, Гц'],
    ['size', 'Длина реализации'],
    ['filterFreq', 'Частота фильтра, Гц'],
    ['avgCount', 'Число усреднений'],
] as const
const limitFields = [
    ['warnLimit', 'Нижняя уставка'],
    ['alarmLimit', 'Верхняя уставка'],
] as const

export function FunctionEditor({
    item,
    disabled,
    std500,
    diagnostic,
    channels,
    onChange,
    setFormDirty,
}: {
    item: RouteItem
    disabled: boolean
    std500: boolean
    diagnostic: boolean
    channels: UnitChannel[]
    onChange: (item: RouteItem) => void
    setFormDirty: (dirty: boolean) => void
}) {
    const {register, registerLimit, errors, body, channel, editableNumeric, showLimits, change} =
        useFunctionForm(item, std500, diagnostic, channels, onChange, setFormDirty)
    const fields = showLimits ? [...limitFields, ...numericFields] : numericFields
    if (std500 && !diagnostic) {
        return (
            <ScrollArea className="min-h-0 min-w-0 px-4 py-6">
                <p className="text-ink-muted mb-2 text-xs">
                    Опора {display(body.fulcrumNo)} / {directionLabel(body.direction)} / Функция
                    измерения
                </p>
                <h2 className="mb-4 text-base font-semibold">{functionLabel(item)}</h2>
                <dl className="grid max-w-150 gap-2 text-sm">
                    {[
                        [
                            'Имя в маршруте',
                            normalizeRouteFunctionDisplayName(body.displayName) ??
                                std500Identifier(body.mode, body.upperFreq, body.filterFreq),
                        ],
                        ['Имя в анализаторе', std500AnalyzerPointName(body.mode)],
                        ['Тип измерения', inputKindLabel(body.inputKind)],
                        ['Режим измерения', std500ModeLabel(body.mode)],
                        ['Единицы измерения', std500UnitsLabel(body.units)],
                        ...numericFields.map(([key, label]) =>
                            key === 'upperFreq'
                                ? ['Верхняя частота, кГц', frequencyKhz(body[key])]
                                : [label, display(body[key])],
                        ),
                        ['Комментарий', std500FunctionComment(body)],
                    ].map(([label, value]) => (
                        <div key={label} className="grid grid-cols-2 gap-4">
                            <dt className="font-semibold">{label}</dt>
                            <dd>{value}</dd>
                        </div>
                    ))}
                </dl>
            </ScrollArea>
        )
    }
    return (
        <ScrollArea className="min-h-0 min-w-0 px-4 py-6">
            <p className="text-ink-muted mb-2 text-xs">
                Опора {display(body.fulcrumNo)} / {directionLabel(body.direction)} /{' '}
                {diagnostic ? 'Функция расчета' : 'Функция измерения'}
            </p>
            <h2 className="mb-4 text-base font-semibold">{functionLabel(item)}</h2>
            <form
                onChange={change}
                onSubmit={(event) => event.preventDefault()}
                aria-label="Параметры функции"
                className="max-w-150"
            >
                <fieldset disabled={disabled} className="space-y-1 disabled:opacity-80">
                    {[
                        ['Тип измерения', inputKindLabel(body.inputKind)],
                        ['Режим измерения', display(body.mode)],
                        ['Единицы измерения', display(body.units)],
                    ].map(([label, value]) => (
                        <label
                            key={label}
                            className="grid items-center gap-x-4 gap-y-1 text-sm lg:grid-cols-[minmax(130px,1fr)_minmax(120px,1fr)]"
                        >
                            <span className="font-semibold">{label}</span>
                            <Input readOnly value={value} className="rounded-sm px-2 text-sm" />
                        </label>
                    ))}
                    {fields.map(([key, label]) => {
                        const limit = key === 'warnLimit' || key === 'alarmLimit'
                        const inputId = 'route-field-' + key
                        const errorId = inputId + '-error'
                        const error = limit ? errors[key]?.message : undefined
                        return (
                            <div
                                key={key}
                                className="grid items-center gap-x-4 gap-y-1 text-sm lg:grid-cols-[minmax(130px,1fr)_minmax(120px,1fr)]"
                            >
                                <Label htmlFor={inputId} className="leading-5 font-semibold">
                                    {label}
                                </Label>
                                <Input
                                    id={inputId}
                                    type="number"
                                    className="rounded-sm px-2 text-sm"
                                    step={key === 'size' || key === 'avgCount' ? 1 : 'any'}
                                    min={limit ? undefined : 0}
                                    readOnly={!limit && !editableNumeric}
                                    aria-describedby={error ? errorId : undefined}
                                    {...(limit
                                        ? registerLimit(key)
                                        : register(key, {valueAsNumber: true}))}
                                />
                                {error && (
                                    <p
                                        id={errorId}
                                        className="text-critical-text text-xs lg:col-start-2"
                                    >
                                        {error}
                                    </p>
                                )}
                            </div>
                        )
                    })}
                    <label
                        htmlFor="route-comment"
                        className="bg-gray-5 mt-2 block px-2 py-1 text-xs"
                    >
                        Комментарий
                        <Input
                            id="route-comment"
                            className="rounded-none border-0 bg-transparent px-0 text-sm shadow-none"
                            {...register('comment')}
                            readOnly={std500}
                        />
                    </label>
                </fieldset>
            </form>
            {!diagnostic && (
                <>
                    <dl className="text-ink-muted mt-4 grid max-w-150 gap-1 text-xs">
                        <div className="flex flex-wrap gap-x-2">
                            <dt>Канал агрегата:</dt>
                            <dd>
                                {body.unitChannelNo == null
                                    ? 'Не назначен'
                                    : display(body.unitChannelNo) +
                                      (channel ? ' · ' + channel.name : '')}
                            </dd>
                        </div>
                        <div className="flex flex-wrap gap-x-2">
                            <dt>Приборный контекст:</dt>
                            <dd>{display(body.deviceType)}</dd>
                        </div>
                        <div className="flex flex-wrap gap-x-2">
                            <dt>Адрес:</dt>
                            <dd>{display(item.tagAddr)}</dd>
                        </div>
                    </dl>
                    {std500 && (
                        <p className="text-ink-muted mt-4 text-xs leading-5">
                            У профиля измерения СТД-500 фиксированные настройки.
                        </p>
                    )}
                    <details className="text-ink-muted mt-4 max-w-150 text-xs">
                        <summary className="cursor-pointer">
                            Полная конфигурация · только чтение
                        </summary>
                        <ScrollArea className="max-h-64 min-h-0">
                            <pre className="bg-gray-5 mt-2 rounded p-3">
                                {JSON.stringify(item.measurementConfig, null, 2)}
                            </pre>
                        </ScrollArea>
                    </details>
                </>
            )}
        </ScrollArea>
    )
}
