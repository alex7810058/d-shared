import {Info} from 'lucide-react'

import type {DiagnosisRun} from '@/entities/diagnosis'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'

export function ForecastDiagnosisRow({
    run,
    onOpen,
    pending,
    onActive,
}: {
    run: DiagnosisRun & {label: string; dateLabel: string; duplicate: boolean}
    onOpen: (id: number, trigger: HTMLButtonElement) => void
    pending: boolean
    onActive: (run: DiagnosisRun, active: boolean) => void
}) {
    const comment = run.comment?.trim()
    return (
        <li className="relative flex min-w-0 items-start">
            <Checkbox
                aria-label={`Участие в прогнозе: ${run.label}`}
                checked={run.active !== false}
                disabled={pending || run.active === undefined || !run.diagnosticRouteId}
                onCheckedChange={(value) => onActive(run, value === true)}
                className="absolute top-2 left-2 z-10"
            />
            <Button
                type="button"
                variant="ghost"
                className="hover:bg-accent-10 flex h-auto min-h-10 w-full min-w-0 flex-col items-start justify-start gap-0 rounded-sm py-1 pr-8 pl-10 text-left font-normal"
                aria-haspopup="dialog"
                onClick={(event) => onOpen(run.id, event.currentTarget)}
            >
                <time
                    className="max-w-full text-base leading-6 whitespace-normal"
                    dateTime={run.date}
                >
                    {run.dateLabel}
                </time>
                {run.duplicate && <span className="text-gray-70 text-xs">№ {run.id}</span>}
                {comment && (
                    <span className="text-gray-70 block w-full truncate text-xs leading-4">
                        {comment}
                    </span>
                )}
            </Button>
            {comment && (
                <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Показать комментарий"
                            className="text-blue-70 hover:text-blue-80 absolute top-0 right-0 hover:bg-transparent"
                        >
                            <Info className="size-5" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent
                        aria-label="Комментарий"
                        side="bottom"
                        className="border-gray-10 w-max max-w-[min(594px,var(--radix-popover-content-available-width))] rounded bg-white px-4 py-2"
                    >
                        <p className="text-gray-70 mb-1 text-xs">Комментарий:</p>
                        <p className="text-sm wrap-anywhere whitespace-pre-wrap">{comment}</p>
                    </PopoverContent>
                </Popover>
            )}
        </li>
    )
}
