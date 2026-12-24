import {
    describeAcousticPeriod,
    describeAcousticRecord,
    type SpectraEntry,
} from '@/features/measurement-selection'
import {Checkbox} from '@/shared/ui/checkbox'
import {cn} from '@/shared/lib/utils'

interface CalculationsAcousticsPanelProps {
    entries: SpectraEntry[]
    selectedKey: string | null
    onSelect: (key: string) => void
    checkedKeys: Set<string>
    onToggleCheck: (key: string, checked: boolean) => void
}

/** Правая панель «Акустики»: список записей с чекбоксами (множественный выбор). */
export function CalculationsAcousticsPanel({
    entries,
    selectedKey,
    onSelect,
    checkedKeys,
    onToggleCheck,
}: CalculationsAcousticsPanelProps) {
    return (
        <div aria-label="Акустики" className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between rounded-tl-lg rounded-tr-lg bg-blue-20 px-4">
                <div className="mr-5 py-1.5 text-sm font-semibold">Акустики</div>
                <div className="py-1.5 text-xs text-gray-500">{entries.length}</div>
            </div>
            <div className="flex-1 overflow-y-auto rounded-bl-lg rounded-br-lg bg-gray-5 p-2">
                {entries.length === 0 ? (
                    <div className="p-2 text-sm text-gray-500 italic">
                        Нет выбранных записей
                    </div>
                ) : (
                    <ul className="space-y-1">
                        {entries.map((entry) => {
                            const active = entry.key === selectedKey
                            const checked = checkedKeys.has(entry.key)
                            return (
                                <li key={entry.key}>
                                    <div
                                        className={cn(
                                            'flex items-center gap-2 rounded-lg px-3 py-2 transition-colors',
                                            active ? 'bg-blue-20' : 'hover:bg-gray-10',
                                        )}
                                    >
                                        <Checkbox
                                            checked={checked}
                                            onCheckedChange={(v) =>
                                                onToggleCheck(entry.key, v === true)
                                            }
                                            aria-label={`Отметить ${describeAcousticRecord(entry)}`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => onSelect(entry.key)}
                                            className="min-w-0 flex-1 text-left"
                                        >
                                            <div className="truncate text-sm font-medium">
                                                {describeAcousticRecord(entry)}
                                            </div>
                                            <div className="truncate text-xs text-gray-500">
                                                {entry.aggregateName} ·{' '}
                                                {describeAcousticPeriod(entry.period)}
                                            </div>
                                        </button>
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </div>
        </div>
    )
}
