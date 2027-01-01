import {useId} from 'react'

import type {RepairDates} from '@/entities/block-repairs'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'
import {DialogFooter} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {Textarea} from '@/shared/ui/textarea'

import type {Change, Entry} from '../api'
import {useJournalDraft, useRepairSource} from '../hooks/useJournalDraft'
import {day} from '../utils/utils'

type Props = {submit: (change: Change) => void; busy: boolean; close: () => void}

export function RepairEditor({uid, ...props}: Props & {uid: number}) {
    const query = useRepairSource(uid)
    if (query.isPending || query.isFetching)
        return <DataState title="Загрузка дат ремонта" tone="loading" />
    if (query.isError)
        return (
            <DataState
                title="Не удалось загрузить даты ремонта"
                tone="error"
                action={
                    <Button variant="outline" onClick={() => void query.refetch()}>
                        Повторить
                    </Button>
                }
            />
        )
    if (!query.data.blocks.length) return <DataState title="У агрегата нет блоков для ремонта" />
    return <JournalEditor {...props} dates={query.data} />
}

export function JournalEditor({
    entry,
    dates,
    submit,
    busy,
    close,
}: Props & {entry?: Entry; dates?: RepairDates}) {
    const {register, errors, source, selected, toggle, preview, onSubmit} = useJournalDraft(
        submit,
        entry,
        dates,
    )
    const field = useId()
    const all = source?.blocks.map((b) => b.blockId) ?? []
    const checked = new Set(selected)
    const repair = source || (entry && entry.source !== 'note')
    return (
        <form className="grid min-w-0 gap-4 text-sm" onSubmit={onSubmit} noValidate>
            {source && (
                <>
                    <label htmlFor={field} className="grid gap-1.5">
                        Дата ремонта
                        <Input
                            id={field}
                            type="date"
                            disabled={busy}
                            {...register('repair.date')}
                        />
                    </label>
                    {errors.repair?.date && (
                        <p role="alert" className="text-critical-text">
                            {errors.repair.date.message}
                        </p>
                    )}
                    <fieldset disabled={busy} className="grid min-w-0 gap-2">
                        <legend className="mb-2 font-medium">Блоки агрегата</legend>
                        <label htmlFor={field + '-all'} className="flex items-center gap-2">
                            <Checkbox
                                id={field + '-all'}
                                checked={
                                    selected.length === all.length ||
                                    (selected.length ? 'indeterminate' : false)
                                }
                                onCheckedChange={(v) => toggle(v === true ? all : [])}
                            />
                            Все блоки
                        </label>
                        <div className="border-gray-10 max-h-44 overflow-y-auto rounded border py-1">
                            {source.blocks.map(({blockId, blockName, repairDate}, i) => (
                                <label
                                    key={blockId}
                                    htmlFor={field + '-' + i}
                                    className={
                                        checked.has(blockId)
                                            ? 'bg-blue-20 flex items-center gap-2 px-3 py-1.5'
                                            : 'hover:bg-accent-10 flex items-center gap-2 px-3 py-1.5'
                                    }
                                >
                                    <Checkbox
                                        id={field + '-' + i}
                                        checked={checked.has(blockId)}
                                        onCheckedChange={(v) =>
                                            toggle(
                                                v === true
                                                    ? [...selected, blockId]
                                                    : selected.filter((id) => id !== blockId),
                                            )
                                        }
                                    />
                                    <span className="min-w-0 flex-1 wrap-anywhere">
                                        {i + 1}. {blockName || blockId}
                                    </span>
                                    <span className="text-gray-60">{day(repairDate)}</span>
                                </label>
                            ))}
                        </div>
                        {errors.repair?.selected && (
                            <p role="alert" className="text-critical-text">
                                {errors.repair.selected.message}
                            </p>
                        )}
                    </fieldset>
                    {preview && (
                        <div className="bg-blue-10 grid gap-1 rounded p-3">
                            <p>
                                Дата ремонта для прогноза после сохранения —{' '}
                                <strong>{day(preview.latest)}</strong>
                            </p>
                            {preview.earlier && (
                                <p className="text-critical-text">
                                    Вы замените более позднюю дату ремонта ранней.
                                </p>
                            )}
                        </div>
                    )}
                </>
            )}
            {entry && repair && (
                <p>Изменится только описание. Даты ремонта можно скорректировать в «Прогнозах».</p>
            )}
            <label className="grid min-w-0 gap-1.5">
                {repair ? 'Описание ремонта' : 'Текст записи'}
                <Textarea
                    disabled={busy}
                    className="max-h-52 min-h-28 resize-y"
                    maxLength={4000}
                    placeholder={
                        repair
                            ? 'Какие работы выполнили?'
                            : 'Наблюдения, выполненные работы или планы'
                    }
                    {...register('text')}
                />
            </label>
            {errors.text && (
                <p role="alert" className="text-critical-text">
                    {errors.text.message}
                </p>
            )}
            <DialogFooter>
                <Button type="button" variant="outline" disabled={busy} onClick={close}>
                    Отмена
                </Button>
                <Button type="submit" disabled={busy}>
                    {busy ? 'Сохранение…' : 'Сохранить'}
                </Button>
            </DialogFooter>
        </form>
    )
}
