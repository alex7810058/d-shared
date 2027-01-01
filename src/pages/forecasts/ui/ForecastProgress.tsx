import {CircleStop} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {Progress} from '@/shared/ui/progress'

import type {useForecastProgress} from '../hooks/useForecastProgress'

type ProgressState = NonNullable<ReturnType<typeof useForecastProgress>>

export function ForecastProgress({progress}: {progress: ProgressState}) {
    const {stopping, saving, phase, percent, stop} = progress
    const label = stopping
        ? 'Останавливаем прогноз…'
        : saving
          ? 'Сохранение прогноза…'
          : phase === 'DP'
            ? 'Расчёт диагностических параметров'
            : phase === 'DS'
              ? 'Расчёт диагностических состояний'
              : 'Расчёт прогноза'
    return (
        <div className="flex flex-wrap items-center gap-3 pb-3">
            <div className="max-w-96 min-w-40 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                    <span>{label}</span>
                    {percent !== null && <span className="tabular-nums">{percent}%</span>}
                </div>
                <Progress value={percent} aria-label="Ход расчёта прогноза" />
            </div>
            <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Остановить прогноз"
                title="Остановить прогноз"
                disabled={!stop}
                onClick={stop}
            >
                <CircleStop /> Остановить
            </Button>
        </div>
    )
}
