import {useId} from 'react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/shared/ui/select'
import {Textarea} from '@/shared/ui/textarea'

import type {AcousticDeleteAction} from '../../hooks/useAcousticDeletion'
import type {useSpectraData} from '../../hooks/useSpectraData'
import type {useSpectraSelection} from '../../hooks/useSpectraSelection'
import type {AcousticSource, SpectraEntry} from '../../model/spectra'
import {describeAcousticPeriod, describeAcousticRecord} from '../../utils/utils'
import {SpectraList} from './SpectraList'
import {SpectraSources} from './SpectraSources'

const types = [
    ['spectrum', 'Прямые спектры'],
    ['envelope', 'Спектры огибающих'],
    ['signal', 'Сигналы'],
    ['scalar', 'Скалярные параметры'],
] as const

type Props = {
    name: string
    unitId?: string
    source: AcousticSource
    onSourceChange: (value: string) => void
    data: ReturnType<typeof useSpectraData>
    deletion?: {records?: AcousticDeleteAction; dates?: AcousticDeleteAction}
    selection: ReturnType<typeof useSpectraSelection>
    onActivate: (key: string, trigger: HTMLButtonElement) => void
    children?: React.ReactNode
}

/** Показывает выбор измерений, дат и опор для переданного сценария. */
export function MeasurementSelection({
    name,
    unitId,
    source,
    onSourceChange,
    data,
    deletion,
    selection,
    onActivate,
    children,
}: Props) {
    const filterId = useId()
    const active: SpectraEntry | undefined =
        data.measured.find((entry) => entry.key === selection.active) ?? data.measured[0]
    return (
        <div className="@container sm:h-full">
            <div className="flex min-h-0 flex-col items-stretch gap-3 sm:h-full @min-[52rem]:flex-row">
                <section
                    aria-label="Записи агрегата"
                    className="border-gray-10 flex min-h-0 min-w-0 flex-col rounded border bg-white p-3 sm:flex-[2] @min-[52rem]:flex-[1.27]"
                >
                    <h3
                        className="mb-1 shrink-0 truncate text-2xl leading-8 font-normal"
                        title={name}
                    >
                        {name}
                    </h3>
                    <div className="flex min-h-0 flex-1 flex-col gap-2">
                        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                            <h4 className="text-xl leading-[27px] font-semibold">
                                Измеренные данные
                            </h4>
                            {unitId && (
                                <Select value={source} onValueChange={onSourceChange}>
                                    <SelectTrigger size="sm" aria-label="Источник измерений">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectGroup>
                                            <SelectItem value="archive">Архив</SelectItem>
                                            <SelectItem value="savedMeasurements">
                                                Сохранённые измерения
                                            </SelectItem>
                                        </SelectGroup>
                                    </SelectContent>
                                </Select>
                            )}
                        </div>
                        <fieldset
                            aria-label="Типы измеренных данных"
                            className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-0"
                        >
                            {types.map(([id, label]) => (
                                <label
                                    key={id}
                                    htmlFor={filterId + id}
                                    className="flex min-h-8 items-center gap-2 text-base leading-[21px]"
                                >
                                    <Checkbox
                                        id={filterId + id}
                                        checked={data.filters.includes(id)}
                                        onCheckedChange={(checked) =>
                                            data.changeFilter(id, checked === true)
                                        }
                                    />
                                    {label}
                                </label>
                            ))}
                            <Button
                                variant="link"
                                size="xs"
                                className="text-sm font-normal"
                                disabled={data.filters.length === 0}
                                onClick={data.clearFilters}
                            >
                                Снять фильтр
                            </Button>
                        </fieldset>
                        {data.failed.length > 0 && (
                            <DataState
                                tone={data.measured.length ? 'partial' : 'error'}
                                title="Не удалось загрузить измерения за некоторые даты"
                                action={
                                    <Button
                                        size="xs"
                                        variant="outline"
                                        onClick={() => {
                                            for (const query of data.failed) void query.refetch()
                                        }}
                                    >
                                        Повторить
                                    </Button>
                                }
                            />
                        )}
                        {data.pending && data.measured.length > 0 && (
                            <output className="text-ink-muted block text-sm">
                                Загружаются записи за другие даты…
                            </output>
                        )}
                        <SpectraList
                            name="Измеренные данные"
                            rows={data.measured.map((entry) => ({
                                key: entry.key,
                                label: describeAcousticRecord(entry),
                                detail: describeAcousticPeriod(entry.period),
                            }))}
                            selection={selection}
                            deletionScope={deletion?.records ? 'records' : undefined}
                            deletion={deletion?.records}
                            onActivate={onActivate}
                            className="border-gray-10 min-h-0 flex-1 rounded border max-sm:max-h-60"
                            empty={
                                <output className="text-ink-muted block p-2 text-sm">
                                    {data.pending
                                        ? 'Загрузка измеренных данных…'
                                        : data.hasDates
                                          ? 'Нет подходящих записей'
                                          : 'Выберите даты измерений'}
                                </output>
                            }
                        />
                        <div className="bg-gray-5 shrink-0 rounded p-1">
                            <label
                                htmlFor={`${filterId}-comment`}
                                className="block text-xs leading-4"
                            >
                                Комментарий
                            </label>
                            <Textarea
                                id={`${filterId}-comment`}
                                value={active?.sourceComment ?? ''}
                                title={active?.sourceComment}
                                readOnly
                                rows={1}
                                className="mt-1 field-sizing-fixed min-h-[21px] resize-none overflow-hidden rounded-none border-0 p-0 text-base leading-[21px] shadow-none md:text-base"
                            />
                        </div>
                    </div>
                    {children}
                </section>
                <SpectraSources data={data} deletion={deletion?.dates} />
            </div>
        </div>
    )
}
