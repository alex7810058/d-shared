import {Play, Save} from 'lucide-react'

import {SelectField} from '@/shared/ui/select-field'
import {Button} from '@/shared/ui/button'

import type {DisplayType} from '@/pages/operations/model/calculations'

const OPTIONS: Array<{value: string; label: string; disabled?: boolean}> = [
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

interface CalculationsDisplayPanelProps {
    value: DisplayType
    onChange: (value: DisplayType) => void
    onStart: () => void
    startDisabled: boolean
    isPending: boolean
    onSaveLogs: () => void
    hasLogs: boolean
}

/** Правая панель «Отображение»: селект типа графика, кнопки запуска и сохранения логов. */
export function CalculationsDisplayPanel({
    value,
    onChange,
    onStart,
    startDisabled,
    isPending,
    onSaveLogs,
    hasLogs,
}: CalculationsDisplayPanelProps) {
    return (
        <div>
            <div className="flex items-center justify-between rounded-tl-lg rounded-tr-lg bg-blue-20 px-4">
                <div className="py-1.5 text-sm font-semibold">Отображение</div>
                <div className="flex gap-1">
                    <Button
                        type="button"
                        variant="ghost"
                        aria-label="Сохранить логи запросов"
                        title="Сохранить логи запросов в JSON"
                        className="size-6"
                        disabled={!hasLogs}
                        onClick={onSaveLogs}
                    >
                        <Save className="size-4" />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        aria-label="Запрос графиков"
                        title="Запрос графиков"
                        className="size-6"
                        disabled={startDisabled || isPending}
                        onClick={onStart}
                    >
                        <Play className="size-4" />
                    </Button>
                </div>
            </div>
            <div className="rounded-bl-lg rounded-br-lg bg-gray-5 p-4">
                <SelectField
                    className="w-full"
                    aria-label="Тип отображения"
                    value={value}
                    placeholder="Выберите тип"
                    onValueChange={(next) => onChange(next as DisplayType)}
                    options={OPTIONS}
                />
            </div>
        </div>
    )
}
