import type {OperationsSpectrumSeries} from '@/pages/operations/model/acoustic-series'
import type {DisplayType} from '@/pages/operations/model/calculations'
import {DISPLAY_OPTIONS} from '@/pages/operations/model/calculations-graph'
import {SelectField} from '@/shared/ui/select-field'

import {OperationsGraph} from './OperationsGraph'

export interface GraphPanelProps {
    value: DisplayType
    onChange: (value: DisplayType) => void
    isPending: boolean
    graphData: OperationsSpectrumSeries | null
    yLabel: string
}

/** Блок одного графика: селект типа отображения сверху, под ним график. */
export function CalculationsGraphPanel({
    value,
    onChange,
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
