import {Button} from '@/shared/ui/button'

import {RawResponse} from './RawResponse'
import {OperationsGraph, type GraphSeriesData} from './OperationsGraph'

export interface GraphPanelProps {
    onStart: () => void
    startDisabled: boolean
    isPending: boolean
    error: unknown
    graphData: GraphSeriesData | null
    yLabel: string
    rawData: unknown
}

/** Левая панель вкладки «Расчёты»: кнопка «Старт» и область графика/JSON. */
export function CalculationsGraphPanel({
    onStart,
    startDisabled,
    isPending,
    error,
    graphData,
    yLabel,
    rawData,
}: GraphPanelProps) {
    console.log('[GraphPanel] graphData:', graphData, 'rawData:', rawData, 'error:', error, 'isPending:', isPending)
    return (
        <div className="flex shrink-0 flex-col rounded-xl bg-white px-4 py-2 shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
            <div className="flex shrink-0 items-center justify-between pb-2">
                <Button
                    type="button"
                    size="sm"
                    onClick={onStart}
                    disabled={startDisabled || isPending}
                >
                    {isPending ? 'Загрузка…' : 'Старт'}
                </Button>
            </div>
            <div className="min-h-0">
                {isPending ? null : error ? (
                    <RawResponse data={error} />
                ) : graphData ? (
                    <OperationsGraph series={graphData} yLabel={yLabel} />
                ) : rawData !== null && rawData !== undefined ? (
                    <RawResponse data={rawData} />
                ) : null}
            </div>
        </div>
    )
}
