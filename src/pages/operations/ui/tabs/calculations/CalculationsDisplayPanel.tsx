import {SelectField} from '@/shared/ui/select-field'

import type {DisplayType} from '@/pages/operations/model/calculations'

const OPTIONS: Array<{value: string; label: string}> = [
    {value: 'signal', label: 'Сигнал'},
    {value: 'spectrum', label: 'Спектр'},
    {value: 'phase', label: 'Фаза'},
]

interface CalculationsDisplayPanelProps {
    value: DisplayType
    onChange: (value: DisplayType) => void
}

/** Правая панель «Отображение»: один селект типа графика. */
export function CalculationsDisplayPanel({value, onChange}: CalculationsDisplayPanelProps) {
    return (
        <div>
            <div className="flex items-center justify-between rounded-tl-lg rounded-tr-lg bg-blue-20 px-4">
                <div className="py-1.5 text-sm font-semibold">Отображение</div>
            </div>
            <div className="rounded-bl-lg rounded-br-lg bg-gray-5 p-4">
                <SelectField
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
