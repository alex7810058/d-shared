import {CircleStop} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {Progress} from '@/shared/ui/progress'

import type {DiagnosisProgress} from '../api/diagnosis-launch-repository'

function formatCount(done?: number | null, total?: number | null) {
    return done == null || total == null ? 'ожидание данных' : `${done} из ${total}`
}

/** Оставляет отмену рядом с заголовком при любом объёме подробностей расчёта. */
export function DiagnosisProgressTitle({onCancel}: {onCancel?: () => void}) {
    return (
        <div className="flex min-h-7 w-full items-center justify-between gap-2">
            <span>Диагноз ставится…</span>
            {onCancel && (
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="bg-primary/8 text-primary hover:bg-primary/15 hover:text-primary active:bg-primary/20 h-7 gap-1.5 rounded-lg text-sm font-medium max-[370px]:size-7 max-[370px]:p-0!"
                    aria-label="Отменить"
                    title="Отменить диагностирование"
                    onClick={onCancel}
                >
                    <CircleStop aria-hidden="true" className="size-4" />
                    <span className="max-[370px]:sr-only">Отменить</span>
                </Button>
            )}
        </div>
    )
}

/** Показывает фазу и полученные от Hub счётчики внутри одного уведомления. */
export function DiagnosisProgressToast({
    progress,
    message,
    note,
}: {
    progress: DiagnosisProgress | null
    message?: string
    note?: string
}) {
    const phase = progress?.workPhase
    const percent =
        progress?.contractVersion === 'dies-diagnostic-runtime-progress.v2' &&
        progress.percentScope === 'phase' &&
        (phase === 'DP' || phase === 'DS') &&
        typeof progress.percent === 'number' &&
        Number.isFinite(progress.percent) &&
        progress.percent >= 0 &&
        progress.percent <= 100
            ? progress.percent
            : null

    return (
        <div className="mt-2 grid gap-2">
            <p>
                {message ??
                    (phase === 'DP'
                        ? 'Расчёт диагностических параметров'
                        : phase === 'DS'
                          ? 'Расчёт диагностических состояний'
                          : 'Ожидаем данные от сервера')}
            </p>
            <Progress value={percent} aria-label="Прогресс текущего этапа диагностирования" />
            {progress && (progress.dpTotal != null || progress.dsTotal != null) && (
                <p className="text-sm tabular-nums">
                    ДП: {formatCount(progress?.dpCompleted, progress?.dpTotal)} · ДС:{' '}
                    {formatCount(progress?.dsCompleted, progress?.dsTotal)}
                </p>
            )}
            {progress?.contractVersion === 'dies-diagnostic-runtime-progress.v1' &&
                progress.stage && <p>{progress.stage}</p>}
            {note && <p className="text-sm">{note}</p>}
        </div>
    )
}
