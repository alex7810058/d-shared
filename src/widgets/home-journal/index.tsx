import {Plus, RefreshCw, Wrench} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {TooltipProvider} from '@/shared/ui/tooltip'

import {useJournal, useJournalActions} from './hooks/useJournal'
import {JournalDialog} from './ui/JournalDialog'
import {Action, JournalRow} from './ui/JournalRow'

export function JournalTab({uid}: {uid: number}) {
    const {section, switchSection, deleted, list, items, before, first, newer, older} =
        useJournal(uid)
    const actions = useJournalActions(uid, first)
    return (
        <TooltipProvider delayDuration={300}>
            <section
                aria-label="Журнал агрегата"
                className="border-gray-10 flex h-full min-h-0 flex-col rounded-lg border bg-white"
            >
                <div className="border-gray-10 flex flex-wrap items-center gap-2 border-b p-3">
                    <SegmentedControl
                        aria-label="Раздел журнала"
                        value={section}
                        onValueChange={switchSection}
                        options={[
                            {value: 'active', label: 'Записи'},
                            {value: 'deleted', label: 'Удалённые'},
                        ]}
                    />
                    <Action
                        icon={RefreshCw}
                        label="Обновить журнал"
                        run={() => void list.refetch()}
                        disabled={list.isFetching}
                    />
                    {!deleted && (
                        <div className="ml-auto flex flex-wrap gap-2">
                            <Button
                                size="sm"
                                variant="outline"
                                aria-label="Добавить ремонт"
                                title="Добавить ремонт"
                                onClick={() => actions.setPanel({mode: 'repair'})}
                            >
                                <Wrench />
                                Ремонт
                            </Button>
                            <Button
                                size="sm"
                                aria-label="Добавить запись"
                                title="Добавить запись"
                                onClick={() => actions.setPanel({mode: 'create'})}
                            >
                                <Plus />
                                Добавить запись
                            </Button>
                        </div>
                    )}
                </div>
                <div key={section + (before ?? '')} className="min-h-0 overflow-y-auto">
                    {list.isPending ? (
                        <DataState className="m-4" tone="loading" title="Загрузка журнала" />
                    ) : list.isError ? (
                        <DataState
                            className="m-4"
                            title="Не удалось обновить журнал"
                            tone="error"
                            action={
                                <Button variant="outline" onClick={() => void list.refetch()}>
                                    Повторить
                                </Button>
                            }
                        />
                    ) : (
                        !items.length && (
                            <DataState
                                className="m-4"
                                title={
                                    before
                                        ? 'На этой странице больше нет записей'
                                        : deleted
                                          ? 'Удалённых записей нет'
                                          : 'В журнале пока нет записей'
                                }
                            >
                                {!before &&
                                    !deleted &&
                                    'Добавьте наблюдение или укажите, какие работы выполнили при ремонте.'}
                            </DataState>
                        )
                    )}
                    <ol>
                        {items.map((entry) => (
                            <JournalRow key={entry.id} entry={entry} open={actions.setPanel} />
                        ))}
                    </ol>
                </div>
                {(newer || older) && (
                    <div className="border-gray-10 flex shrink-0 justify-center gap-2 border-t p-2">
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={!newer || list.isFetching}
                            onClick={newer}
                        >
                            Новые записи
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={!older || list.isFetching}
                            onClick={older}
                        >
                            Ранние записи
                        </Button>
                    </div>
                )}
                <JournalDialog uid={uid} actions={actions} />
            </section>
        </TooltipProvider>
    )
}
