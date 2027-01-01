import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {DialogFooter} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'
import {TooltipProvider} from '@/shared/ui/tooltip'

import {useBearingAnalogPagination} from '../hooks/useBearingAnalogPagination'
import {
    analogFields,
    bearingAnalogDetails,
    type BearingAnalogItem,
    type BearingAnalogResult,
} from '../model/bearing-analog-search'
import {isClearance} from '../model/geometry-fields'
import {bearingKindFromDetails, readBearingNumber} from '../model/mappers'
import {BearingResultButton} from './BearingResultButton'

function ResultParameters({item}: {item: BearingAnalogItem}) {
    const values = bearingAnalogDetails(item.details)
    const groups = analogFields[bearingKindFromDetails(item.details)]

    return (
        <section
            aria-label="Параметры найденной модели"
            className="border-border col-span-full border-t pt-2"
        >
            <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                {groups.map(({title, fields}) => (
                    <div key={title} className={title ? 'min-w-0' : 'min-w-0 sm:col-span-2'}>
                        {title && <p className="text-xs font-semibold">{title}</p>}
                        <dl className={title ? 'text-sm' : 'grid gap-x-4 text-sm sm:grid-cols-2'}>
                            {fields.map(([key, label]) => {
                                const value = values[key]
                                const text =
                                    typeof value === 'number'
                                        ? String(value)
                                        : typeof value === 'string'
                                          ? value.trim()
                                          : ''
                                return (
                                    <div key={key} className="flex justify-between gap-2">
                                        <dt>{label}</dt>
                                        <dd className="tabular-nums">
                                            {isClearance(key) && readBearingNumber(value) === 0
                                                ? 'Неизвестен'
                                                : text || '—'}
                                        </dd>
                                    </div>
                                )
                            })}
                        </dl>
                    </div>
                ))}
            </div>
        </section>
    )
}

/** Показывает найденные маркировки порциями и раскрывает следующие при прокрутке. */
export function BearingAnalogResults({
    results,
    onClose,
    onSelect,
}: {
    results: BearingAnalogResult[]
    onClose?: () => void
    onSelect: (item: BearingAnalogItem) => void
}) {
    const {visibleResults, viewportRef, listRef, showMoreRef, hasMore, showMore} =
        useBearingAnalogPagination(results)
    const [selectedId, setSelectedId] = useState<number>()
    const showParameters = !!onClose
    const selected = showParameters
        ? (visibleResults.find(({item}) => item.id === selectedId) ?? visibleResults[0])?.item
        : undefined

    return (
        <>
            <section
                aria-label="Результаты поиска аналогов"
                className="flex min-h-0 min-w-0 flex-col gap-2"
            >
                <h4 className="text-sm font-semibold">Результаты</h4>
                <ScrollArea
                    orientation="vertical"
                    viewportRef={viewportRef}
                    contentClassName="pb-3"
                    className={
                        showParameters ? 'border-gray-40 h-56 rounded border py-1' : 'max-h-72'
                    }
                >
                    {visibleResults.length > 0 ? (
                        <TooltipProvider>
                            <ul
                                ref={listRef}
                                className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-x-2 px-1 pr-3"
                            >
                                {visibleResults.map(({item, context}) => (
                                    <li key={item.id} className="min-w-0">
                                        <BearingResultButton
                                            name={item.name}
                                            title={item.path ?? item.name}
                                            context={context}
                                            aria-pressed={
                                                showParameters
                                                    ? selected?.id === item.id
                                                    : undefined
                                            }
                                            onClick={() =>
                                                showParameters
                                                    ? setSelectedId(item.id)
                                                    : onSelect(item)
                                            }
                                        />
                                    </li>
                                ))}
                            </ul>
                        </TooltipProvider>
                    ) : (
                        <output
                            className={
                                showParameters ? 'px-2 text-sm' : 'text-muted-foreground text-sm'
                            }
                        >
                            Нет результатов
                        </output>
                    )}
                    {hasMore && (
                        <div ref={showMoreRef} className="p-1">
                            <Button type="button" size="sm" variant="outline" onClick={showMore}>
                                Показать ещё
                            </Button>
                        </div>
                    )}
                </ScrollArea>
            </section>
            {selected && <ResultParameters item={selected} />}
            {onClose && (
                <DialogFooter className="col-span-full">
                    <Button type="button" variant="outline" onClick={onClose}>
                        Закрыть
                    </Button>
                    <Button
                        type="button"
                        disabled={!selected}
                        onClick={() => selected && onSelect(selected)}
                    >
                        Применить
                    </Button>
                </DialogFooter>
            )}
        </>
    )
}
