import type {OperationsSpectrumSeries} from '@/pages/operations/model/acoustic-series'
import {Input} from '@/shared/ui/input.tsx'

import {OperationsGraph} from './OperationsGraph'

export interface GraphPanelProps {
    title: string
    isPending: boolean
    graphData: OperationsSpectrumSeries | null
    yLabel: string
}

/** Блок одного графика: название Отображения, голубая шапка с опциями, под ней график. */
export function CalculationsGraphPanel({
    title,
    isPending,
    graphData,
    yLabel,
}: GraphPanelProps) {
    return (
        <div className="flex min-h-0 flex-1 flex-col rounded-xl bg-white shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
            <div className="py-1.5 text-sm font-semibold">{title}</div>
            <div className="flex items-center rounded-tl-lg rounded-tr-lg bg-blue-20 px-4 h-10 gap-5 overflow-x-hidden">
                <div className="flex items-center">
                    <span className="mr-2 text-sm font-semibold">Дата</span>
                    <Input className="h-7 w-25 px-2 border-0" defaultValue="" readOnly={true}/>
                </div>
                <div className="flex items-center">
                    <span className="mr-2 text-sm font-semibold">Опора</span>
                    <Input className="h-7 w-10 px-0 border-0 text-center justify-center" defaultValue="" readOnly={true}/>
                </div>
                <div className="flex items-center">
                    <span className="mr-2 text-sm font-semibold">СКЗ</span>
                    <Input className="h-7 w-25 px-2 border-0" defaultValue="" readOnly={true}/>
                </div>
                <div className="flex items-center">
                    <span className="mr-2 text-sm font-semibold">Среднее</span>
                    <Input className="h-7 w-25 px-2 border-0" defaultValue="" readOnly={true}/>
                </div>
                <div className="flex items-center">
                    <span className="mr-2 text-sm font-semibold">Зона</span>
                    <Input className="h-7 w-25 px-2 border-0" defaultValue="0" readOnly={true}/>
                </div>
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
