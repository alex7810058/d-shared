import {useId} from 'react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'

import type {AcousticDeleteAction} from '../../hooks/useAcousticDeletion'
import type {useSpectraData} from '../../hooks/useSpectraData'
import {acousticPeriodKey, describeAcousticPeriod} from '../../utils/utils'
import {SpectraList} from './SpectraList'

export function SpectraSources({
    data,
    deletion,
}: {
    data: ReturnType<typeof useSpectraData>
    deletion?: AcousticDeleteAction
}) {
    const allPointsId = useId()
    const {periods, periodItems, dates, fulcrums, numberKeys, points, allPoints, setAllPoints} =
        data
    return (
        <section
            aria-label="Опоры и даты"
            className="border-gray-10 grid min-h-0 min-w-0 flex-[0.6] gap-x-3 gap-y-2 rounded border bg-white p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:grid-rows-[auto_minmax(0,1fr)] @min-[52rem]:flex-[0.8]"
        >
            <label
                htmlFor={allPointsId}
                className="flex min-h-8 items-center gap-2 text-base sm:col-span-2"
            >
                <Checkbox
                    id={allPointsId}
                    checked={allPoints}
                    onCheckedChange={(checked) => setAllPoints(checked === true)}
                />
                По всем опорам
            </label>
            <div className="flex min-h-0 min-w-0 flex-col">
                {!data.saved && fulcrums.isError ? (
                    <DataState
                        tone="error"
                        title="Не удалось загрузить опоры"
                        action={
                            <Button
                                size="xs"
                                variant="outline"
                                onClick={() => void fulcrums.refetch()}
                            >
                                Повторить
                            </Button>
                        }
                    />
                ) : (
                    <SpectraList
                        name="Опоры"
                        rows={numberKeys.map((key) => ({key, label: `Опора ${key}`}))}
                        selection={points}
                        disabled={allPoints}
                        className="min-h-0 max-sm:max-h-40"
                        empty={
                            <output className="text-ink-muted block p-2 text-sm">
                                {(data.saved ? data.pending : fulcrums.isPending)
                                    ? 'Загрузка опор…'
                                    : 'Нет опор'}
                            </output>
                        }
                    />
                )}
            </div>
            <div className="flex min-h-0 min-w-0 flex-col items-start gap-2">
                <SpectraList
                    name="Даты измерений"
                    rows={periodItems.map((period) => {
                        const label = describeAcousticPeriod(period)
                        return {
                            key: acousticPeriodKey(period),
                            label,
                        }
                    })}
                    selection={dates}
                    deletionScope={deletion ? 'dates' : undefined}
                    deletion={deletion}
                    className="border-gray-10 min-h-0 w-full rounded border max-sm:max-h-48"
                    empty={
                        !periods.isError && (
                            <output className="text-ink-muted block p-2 text-sm">
                                {periods.isPending ? 'Загрузка дат…' : 'Нет дат измерений'}
                            </output>
                        )
                    }
                />
                {periods.isError && (
                    <DataState
                        tone={periodItems.length ? 'partial' : 'error'}
                        title="Не удалось загрузить даты измерений"
                        action={
                            <Button
                                size="xs"
                                variant="outline"
                                className="shrink-0"
                                onClick={() =>
                                    void (periods.isFetchNextPageError
                                        ? periods.fetchNextPage()
                                        : periods.refetch())
                                }
                            >
                                Повторить
                            </Button>
                        }
                    />
                )}
                {periods.hasNextPage && !periods.isError && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        disabled={periods.isFetching}
                        onClick={() => void periods.fetchNextPage()}
                    >
                        {periods.isFetchingNextPage ? 'Загрузка…' : 'Ещё даты'}
                    </Button>
                )}
            </div>
        </section>
    )
}
