import type {DisplayType} from '@/pages/operations/model/calculations'

const OPTIONS: Array<{value: DisplayType; label: string}> = [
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
                <select
                    value={value}
                    onChange={(e) => onChange(e.target.value as DisplayType)}
                    className="w-full rounded-lg border border-gray-10 bg-white px-3 py-2 text-sm"
                >
                    {OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                            {opt.label}
                        </option>
                    ))}
                </select>
            </div>
        </div>
    )
}
