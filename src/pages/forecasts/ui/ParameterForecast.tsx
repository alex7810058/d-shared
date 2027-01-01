import {DataState} from '@/shared/ui/data-state'
import {Input} from '@/shared/ui/input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

import {useParameterForecast} from '../hooks/useParameterForecast'

function Choice({
    title,
    options,
    value,
    change,
    disabled,
}: {
    title: string
    options: {id: number; label: string}[]
    value: number
    change: (value: number) => void
    disabled: boolean
}) {
    return (
        <div className="min-w-0 space-y-1.5">
            <p className="text-gray-70 text-sm">{title}</p>
            <Select
                disabled={disabled}
                value={String(value)}
                onValueChange={(v) => {
                    if (v !== '' && Number(v) !== value) change(Number(v))
                }}
            >
                <SelectTrigger aria-label={title} className="w-full">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {options.map((row) => (
                        <SelectItem key={row.id} value={String(row.id)}>
                            {row.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    )
}

export function ParameterForecast({
    uid,
    routeId,
    onReady,
}: {
    uid: number
    routeId: number
    onReady: (ready: boolean) => void
}) {
    const state = useParameterForecast(uid, routeId, onReady)
    const {item, pending, runId, result} = state
    return (
        <form id="by-parameter" onSubmit={state.submit} className="space-y-5 pt-4">
            {runId && (
                <Choice
                    title="Дата диагноза"
                    value={runId}
                    options={state.active}
                    change={state.changeRun}
                    disabled={pending}
                />
            )}
            {state.error ? (
                <DataState tone="error" title="Не удалось загрузить данные диагноза" />
            ) : state.loading ? (
                <DataState tone="loading" title="Загрузка параметров" />
            ) : !runId ? (
                <DataState title="Нет активных диагнозов для расчёта" />
            ) : !item ? (
                <DataState title="В диагнозе нет рассчитанных параметров для прогноза" />
            ) : (
                <>
                    <div className="grid gap-4 @min-[42rem]:grid-cols-2">
                        <Choice
                            title="Блок и дефект"
                            options={state.groups.map(({label}, id) => ({id, label}))}
                            value={state.defectIndex}
                            change={state.changeDefect}
                            disabled={pending}
                        />
                        <Choice
                            title="Диагностический параметр"
                            options={state.items.map((row, id) => ({
                                id,
                                label: row.name + ' ' + row.pointNo + '-' + (row.targetNo + 1),
                            }))}
                            value={state.parameterIndex}
                            change={state.changeParameter}
                            disabled={pending}
                        />
                    </div>
                    <div className="grid items-start gap-4 @min-[36rem]:grid-cols-3">
                        <div>
                            <p className="text-gray-70 text-sm">Значение параметра</p>
                            <p className="mt-2">
                                {item.value.toLocaleString('ru-RU', {maximumSignificantDigits: 9})}{' '}
                                {item.unit}
                            </p>
                        </div>
                        <div>
                            <p className="text-gray-70 text-sm">Верхняя уставка</p>
                            <p className="mt-2">
                                {item.hiLimit?.toLocaleString('ru-RU', {
                                    maximumSignificantDigits: 9,
                                }) ?? '—'}{' '}
                                {item.unit}
                            </p>
                        </div>
                        <label className="space-y-1.5 text-sm">
                            Новое значение{item.unit ? ' (' + item.unit + ')' : ''}
                            <Input
                                inputMode="decimal"
                                disabled={!item.unit || pending}
                                {...state.field}
                            />
                        </label>
                    </div>
                    {!item.unit && (
                        <DataState
                            tone="partial"
                            title="В архиве не указана единица измерения параметра"
                        />
                    )}
                    {result && (
                        <DataState
                            tone={result.status === 'Predicted' ? 'ready' : 'partial'}
                            title={
                                result.date
                                    ? 'Прогнозируемая дата — ' +
                                      new Date(result.date).toLocaleString('ru-RU')
                                    : result.comment
                            }
                        >
                            {result.status === 'NotValid' && result.date && <p>{result.comment}</p>}
                            {result.model && <p>{result.model}</p>}
                        </DataState>
                    )}
                </>
            )}
        </form>
    )
}
