import {SelectField} from '@/shared/ui/select-field'
import {DataState} from '@/shared/ui/data-state'

import type {OperationsSpectrumSeries} from '../../../model/acoustic-series'
import type {DisplayType} from '../../../model/calculations'
import {DISPLAY_OPTIONS} from '../../../model/calculations-graph'
import {OperationsGraph} from './OperationsGraph'

export interface GraphPanelProps {
    value: DisplayType
    onChange: (value: DisplayType) => void
    isPending: boolean
    graphData: OperationsSpectrumSeries | null
    yLabel: string
    error: Error | null
}

/** Блок одного графика: селект типа отображения сверху, под ним график. */
export function CalculationsGraphPanel({
    value,
    onChange,
    isPending,
    graphData,
    yLabel,
    error,
}: GraphPanelProps) {
    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2 px-4 py-1.5">
                <div className="min-w-0 flex-1">
                    <SelectField
                        className="text-md h-7 border-0! pl-0 font-semibold"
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
                ) : error ? (
                    <DataState tone="error" title="Не удалось построить график">
                        {error.message}
                    </DataState>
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
