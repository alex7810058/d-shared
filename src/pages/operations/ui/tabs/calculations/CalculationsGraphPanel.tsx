import type {OperationsSpectrumSeries} from '@/pages/operations/model/acoustic-series'

import {OperationsGraph} from './OperationsGraph'

export interface GraphPanelProps {
    isPending: boolean
    graphData: OperationsSpectrumSeries | null
    yLabel: string
}

/** Панель одного графика во вкладке «Расчёты». Ошибки и сырые ответы не отображаются. */
export function CalculationsGraphPanel({isPending, graphData, yLabel}: GraphPanelProps) {
    return (
        <div className="flex min-h-0 flex-1 flex-col rounded-xl bg-white px-4 py-2 shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
            <div className="min-h-0 flex-1">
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
