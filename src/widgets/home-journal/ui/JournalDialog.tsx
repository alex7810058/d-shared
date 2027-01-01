import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'

import type {Entry, Revision} from '../api'
import {useJournalHistory, type useJournalActions} from '../hooks/useJournal'
import {stamp} from '../utils/utils'
import {JournalEditor, RepairEditor} from './JournalEditor'
import {Changes} from './JournalRow'

const titles = {
    create: 'Новая запись',
    repair: 'Новый ремонт',
    edit: 'Редактирование записи',
    delete: 'Удалить запись?',
    restore: 'Восстановить запись?',
    history: 'История изменений',
}
const actions: Record<Revision['action'], string> = {
    create: 'Создано',
    edit: 'Изменено',
    delete: 'Удалено',
    restore: 'Восстановлено',
}

function Versions({uid, entry}: {uid: number; entry: Entry}) {
    const query = useJournalHistory(uid, entry.id)
    if (query.isPending) return <DataState title="Загрузка истории" tone="loading" />
    return (
        <div className="min-w-0">
            <Changes entry={entry} />
            {query.isError && (
                <DataState
                    tone="error"
                    title="Не удалось загрузить историю"
                    action={
                        <Button
                            variant="outline"
                            disabled={query.isFetching}
                            onClick={() => {
                                if (query.isFetchNextPageError) void query.fetchNextPage()
                                else void query.refetch()
                            }}
                        >
                            Повторить
                        </Button>
                    }
                />
            )}
            {query.data?.pages[0]?.items.length === 0 && (
                <DataState title="Запись больше недоступна" />
            )}
            <ol className="divide-gray-10 divide-y">
                {query.data?.pages
                    .flatMap((page) => page.items)
                    .map((v) => (
                        <li key={v.version} className="grid gap-1 py-3">
                            <div className="flex flex-wrap items-baseline gap-x-3">
                                <span className="font-medium">
                                    {actions[v.action]} · версия {v.version}
                                </span>
                                <span className="text-gray-60 text-sm wrap-anywhere">
                                    {stamp(v.changedAt)} · {v.authorName}
                                </span>
                            </div>
                            <p className="wrap-anywhere whitespace-pre-wrap">{v.text}</p>
                        </li>
                    ))}
            </ol>
            {query.hasNextPage && !query.isError && (
                <Button
                    variant="outline"
                    disabled={query.isFetching}
                    onClick={() => void query.fetchNextPage()}
                >
                    Ранние версии
                </Button>
            )}
        </div>
    )
}

export function JournalDialog({
    uid,
    actions,
}: {
    uid: number
    actions: ReturnType<typeof useJournalActions>
}) {
    const {panel, busy, setPanel, submit} = actions
    if (!panel) return null
    const close = () => setPanel(null)
    const props = {submit, busy, close}
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !busy) close()
            }}
        >
            <DialogContent
                aria-describedby={undefined}
                showCloseButton={!busy}
                className="max-h-[90vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-xl"
            >
                <DialogHeader>
                    <DialogTitle>{titles[panel.mode]}</DialogTitle>
                </DialogHeader>
                {panel.mode === 'history' && <Versions uid={uid} entry={panel.entry} />}
                {panel.mode === 'repair' && <RepairEditor uid={uid} {...props} />}
                {(panel.mode === 'edit' || panel.mode === 'create') && (
                    <JournalEditor
                        {...props}
                        entry={panel.mode === 'edit' ? panel.entry : undefined}
                    />
                )}
                {(panel.mode === 'delete' || panel.mode === 'restore') && (
                    <>
                        <p className="max-h-44 overflow-y-auto wrap-anywhere whitespace-pre-wrap">
                            {panel.entry.text}
                        </p>
                        {panel.mode === 'delete' && (
                            <p>
                                Запись перейдёт в «Удалённые». До серверной очистки её можно
                                восстановить.
                            </p>
                        )}
                        {panel.entry.source !== 'note' && (
                            <p className="font-medium">
                                Даты ремонта для прогноза останутся прежними.
                            </p>
                        )}
                        <DialogFooter>
                            <Button variant="outline" disabled={busy} onClick={close}>
                                Отмена
                            </Button>
                            <Button
                                variant={panel.mode === 'delete' ? 'destructive' : 'default'}
                                disabled={busy}
                                onClick={() =>
                                    submit({
                                        action: panel.mode === 'delete' ? 'delete' : 'restore',
                                        id: panel.entry.id,
                                        version: panel.entry.version,
                                    })
                                }
                            >
                                {panel.mode === 'delete' ? 'Удалить' : 'Восстановить'}
                            </Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    )
}
