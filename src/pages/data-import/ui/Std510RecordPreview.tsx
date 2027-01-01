import {ChevronLeft, ChevronRight} from 'lucide-react'
import {Fragment, useId, useState} from 'react'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {Std510ImportReport} from '../api/std510-interactive-import'
import {getStd510RecordDetails, getStd510RecordName} from '../utils/std510-record-display'

function RecordPage({records}: {records: Std510ImportReport['records']}) {
    const listHeading = useId()
    const detailsHeading = useId()
    const [selectedKey, setSelectedKey] = useState<string>()
    const selected = records.find((record) => record.sourceKey === selectedKey) ?? records[0]

    return (
        <div className="flex min-h-0 flex-auto flex-col gap-3 sm:flex-row">
            <section
                className={cn(
                    'flex min-h-0 min-w-0 flex-[1_1_0px] flex-col rounded-md border',
                    selected && 'min-h-[min(7rem,24dvh)]',
                )}
            >
                <h3
                    id={listHeading}
                    className="bg-gray-5 shrink-0 rounded-t-md border-b px-3 py-1.5 text-sm font-medium"
                >
                    Имена записей
                </h3>
                {selected ? (
                    <ScrollArea
                        className="flex-1"
                        orientation="vertical"
                        viewportClassName="[&>div]:block!"
                    >
                        <ul aria-labelledby={listHeading} className="divide-y pr-2.5">
                            {records.map((record) => {
                                const name = getStd510RecordName(record.source)
                                return (
                                    <li key={record.sourceKey}>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            aria-pressed={record.sourceKey === selected.sourceKey}
                                            title={name}
                                            className="hover:bg-accent-10 aria-pressed:bg-blue-20 aria-pressed:hover:bg-blue-20 h-auto min-h-8 w-full justify-start rounded-none px-3 py-1 font-normal focus-visible:ring-inset"
                                            onClick={() => setSelectedKey(record.sourceKey)}
                                        >
                                            <span className="min-w-0 truncate">{name}</span>
                                        </Button>
                                    </li>
                                )
                            })}
                        </ul>
                    </ScrollArea>
                ) : (
                    <p className="text-muted-foreground px-3 py-2 text-sm">
                        Нет записей для просмотра
                    </p>
                )}
            </section>
            {selected && (
                <section
                    aria-labelledby={detailsHeading}
                    className="flex min-h-[min(9rem,25dvh)] min-w-0 flex-[0_1_16rem] flex-col self-stretch rounded-md border p-3 sm:max-h-full sm:min-h-0 sm:flex-[2] sm:self-start"
                >
                    <h3 id={detailsHeading} className="mb-1.5 shrink-0 text-sm font-medium">
                        Запись
                    </h3>
                    <ScrollArea
                        key={selected.sourceKey}
                        className="flex-auto"
                        orientation="vertical"
                    >
                        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-0.5 pr-2.5 text-xs/4 sm:gap-y-1 sm:text-sm">
                            {getStd510RecordDetails(selected).map(([label, value]) => (
                                <Fragment key={label}>
                                    <dt className="text-muted-foreground">{label}</dt>
                                    <dd className="wrap-anywhere">{value}</dd>
                                </Fragment>
                            ))}
                        </dl>
                    </ScrollArea>
                </section>
            )}
        </div>
    )
}

export function Std510RecordPreview({
    report,
    busy,
    onShowRecords,
}: {
    report: Std510ImportReport
    busy: boolean
    onShowRecords: (offset: number) => void
}) {
    const {records, snapshotSha256, offset, limit, nextOffset, totalRecords} = report
    return (
        <>
            <RecordPage key={`${snapshotSha256}:${offset}`} records={records} />
            {(offset > 0 || nextOffset !== null) && (
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 text-sm">
                    {records.length > 0 && (
                        <span>
                            {offset + 1}–{offset + records.length} из {totalRecords}
                        </span>
                    )}
                    <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label="Назад"
                        title="Предыдущая страница"
                        disabled={busy || offset === 0}
                        onClick={() => onShowRecords(Math.max(0, offset - limit))}
                    >
                        <ChevronLeft aria-hidden="true" />
                    </Button>
                    <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label="Далее"
                        title="Следующая страница"
                        disabled={busy || nextOffset === null}
                        onClick={() => nextOffset !== null && onShowRecords(nextOffset)}
                    >
                        <ChevronRight aria-hidden="true" />
                    </Button>
                </div>
            )}
        </>
    )
}
