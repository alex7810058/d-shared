import {X} from 'lucide-react'

import type {OperationsSpectrumSeries} from '@/pages/operations/model/acoustic-series'
import {Button} from '@/shared/ui/button'

import {OperationsGraph} from './OperationsGraph'

export interface GraphPanelProps {
    title: string
    isPending: boolean
    graphData: OperationsSpectrumSeries | null
    yLabel: string
    onClose: () => void
}

/** Блок одного графика: голубая шапка с названием и крестиком, под ней график. */
export function CalculationsGraphPanel({
    title,
    isPending,
    graphData,
    yLabel,
    onClose,
}: GraphPanelProps) {
    return (
        <div className="flex min-h-0 flex-1 flex-col rounded-xl bg-white shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
            <div className="flex items-center justify-between rounded-tl-lg rounded-tr-lg bg-blue-20 px-4">
                <div className="py-1.5 text-sm font-semibold">{title}</div>
                <Button
                    type="button"
                    variant="ghost"
                    aria-label="Закрыть график"
                    title="Закрыть график"
                    className="size-6"
                    onClick={onClose}
                >
                    <X className="size-4" />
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
