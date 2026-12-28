import {Play} from 'lucide-react'

import type {OperationsSpectrumSeries} from '@/pages/operations/model/acoustic-series'
import type {DisplayType} from '@/pages/operations/model/calculations'
import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input.tsx'
import {SelectField} from '@/shared/ui/select-field'

import {OperationsGraph} from './OperationsGraph'

const OPTIONS: Array<{value: string; label: string; disabled?: boolean}> = [
    {value: 'none', label: 'Не выбрано'},
    {value: 'signal', label: 'Сигнал'},
    {value: 'spectrum', label: 'Спектр'},
    {value: 'phase', label: 'Фаза'},
    {value: 'phaseDiff', label: 'Разность фаз'},
    {value: 'autocorrelation', label: 'Автокорреляция'},
    {value: 'distribution', label: 'Плотность распределения'},
    {value: 'bispectrum', label: 'Биспектры', disabled: true},
    {value: 'crosscorrelation', label: 'Взаимная корреляция', disabled: true},
    {value: 'orbit', label: 'Орбита', disabled: true},
    {value: 'fullSpectrum', label: 'Полный спектр', disabled: true},
]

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
        <div className="flex min-h-0 flex-1 flex-col rounded-xl bg-white shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
            <div className="flex items-center gap-2 px-4 py-1.5">
                <div className="min-w-0 flex-1">
                    <SelectField
                        className="w-full"
                        aria-label="Тип отображения"
                        value={value}
                        placeholder="Выберите тип"
                        onValueChange={(next) => onChange(next as DisplayType)}
                        options={OPTIONS}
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
            <div className="flex h-10 items-center rounded-tl-lg rounded-tr-lg bg-blue-20 px-4 gap-5 overflow-x-hidden">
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
