import {Play} from 'lucide-react'

import type {OperationsSpectrumSeries} from '@/pages/operations/model/acoustic-series'
import type {DisplayType} from '@/pages/operations/model/calculations'
import {DISPLAY_OPTIONS} from '@/pages/operations/model/calculations-graph'
import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input.tsx'
import {SelectField} from '@/shared/ui/select-field'

import {OperationsGraph} from './OperationsGraph'

export interface GraphPanelProps {
    value: DisplayType
    onChange: (value: DisplayType) => void
    onStart: () => void
    startDisabled: boolean
    isPending: boolean
    graphData: OperationsSpectrumSeries | null
    yLabel: string
}

/** Блок одного графика: селект типа отображения и запуск сверху, панель параметров, под ней график. */
export function CalculationsGraphPanel({
    value,
    onChange,
    onStart,
    startDisabled,
    isPending,
    graphData,
    yLabel,
}: GraphPanelProps) {
    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2 px-4 py-1.5">
                <div className="min-w-0 flex-1">
                    <SelectField
                        className="h-7 text-md border-0! font-semibold pl-0"
                        aria-label="Тип отображения"
                        value={value}
                        placeholder="Выберите тип"
                        onValueChange={(next) => onChange(next as DisplayType)}
                        options={DISPLAY_OPTIONS}
                    />
                </div>
                <Button
                    type="button"
                    variant="ghost"
                    aria-label="Запрос графика"
                    title="Запрос графика"
                    className="size-6 shrink-0"
                    disabled={startDisabled || isPending}
                    onClick={onStart}
                >
                    <Play className="size-4" />
                </Button>
            </div>
            <div className="min-h-0 flex-1 px-4 py-2">
                {isPending ? (
                    <div className="flex h-full items-center justify-center text-sm text-gray-500">
                        Загрузка…
                    </div>
                ) : graphData ? (
                    <OperationsGraph series={graphData} amplitudeLabel={yLabel} />
                ) : (
                    <div className="flex h-full items-center justify-center text-sm text-gray-500 italic">
                        Нет данных
                    </div>
                )}
            </div>
        </div>
    )
}
