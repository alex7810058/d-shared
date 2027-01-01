import {
    History,
    NotebookPen,
    Pencil,
    RotateCcw,
    Trash2,
    Wrench,
    type LucideIcon,
} from 'lucide-react'
import {memo} from 'react'

import {Button} from '@/shared/ui/button'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/shared/ui/tooltip'

import type {Entry} from '../api'
import type {Panel} from '../hooks/useJournal'
import {day, stamp} from '../utils/utils'

export function Action({
    icon: Icon,
    label,
    run,
    disabled = false,
}: {
    icon: LucideIcon
    label: string
    run: () => void
    disabled?: boolean
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-gray-70 hover:bg-accent-10 rounded"
                    aria-label={label}
                    disabled={disabled}
                    onClick={run}
                >
                    <Icon />
                </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    )
}

export function Changes({entry}: {entry: Entry}) {
    if (!entry.repairs.length) return null
    return (
        <ul className="text-gray-70 mt-2 grid gap-1 text-sm">
            {entry.repairs.map((r) => (
                <li key={r.blockId} className="wrap-anywhere">
                    {r.blockName || 'Блок'} (№ {r.blockId}) ·{' '}
                    {r.previous !== r.date && <>{day(r.previous)} → </>}
                    {day(r.date)}
                </li>
            ))}
        </ul>
    )
}

export const JournalRow = memo(function JournalRow({
    entry,
    open,
}: {
    entry: Entry
    open: (panel: Panel) => void
}) {
    const note = entry.source === 'note'
    const Icon = note ? NotebookPen : Wrench
    const action =
        entry.action === 'delete'
            ? 'Удалено'
            : entry.action === 'restore'
              ? 'Восстановлено'
              : 'Изменено'
    return (
        <li className="border-gray-10 flex min-w-0 items-start gap-3 border-b px-4 py-4 last:border-b-0">
            <span
                className={
                    note
                        ? 'bg-gray-5 text-gray-70 rounded-full p-2'
                        : 'bg-blue-10 text-primary rounded-full p-2'
                }
            >
                <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <strong className="font-medium">
                            {note
                                ? 'Запись'
                                : entry.source === 'repair'
                                  ? 'Ремонт'
                                  : 'Даты ремонта · Прогнозы'}
                        </strong>
                        <span className="text-gray-60 text-sm wrap-anywhere">
                            {stamp(entry.createdAt)} · {entry.createdBy}
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <Action
                            icon={History}
                            label="История изменений"
                            run={() => open({mode: 'history', entry})}
                        />
                        {entry.deleted ? (
                            <Action
                                icon={RotateCcw}
                                label="Восстановить запись"
                                run={() => open({mode: 'restore', entry})}
                            />
                        ) : (
                            <>
                                <Action
                                    icon={Pencil}
                                    label="Редактировать запись"
                                    run={() => open({mode: 'edit', entry})}
                                />
                                <Action
                                    icon={Trash2}
                                    label="Удалить запись"
                                    run={() => open({mode: 'delete', entry})}
                                />
                            </>
                        )}
                    </div>
                </div>
                <p className="mt-1 wrap-anywhere whitespace-pre-wrap">{entry.text}</p>
                <Changes entry={entry} />
                {entry.version > 1 && (
                    <p className="text-gray-60 mt-2 text-sm wrap-anywhere">
                        {action} · {stamp(entry.changedAt)} · {entry.authorName}
                    </p>
                )}
            </div>
        </li>
    )
})
