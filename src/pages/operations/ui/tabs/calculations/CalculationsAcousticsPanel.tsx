import {describeAcousticRecord} from '@/features/measurement-selection/utils/utils'
import {cn} from '@/shared/lib/utils'
import {Checkbox} from '@/shared/ui/checkbox'

import type {OperationsSpectraEntry} from '../../../model/canonical-acoustics'

interface CalculationsAcousticsPanelProps {
    entries: OperationsSpectraEntry[]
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
        <div
            aria-label="Акустики"
            className="flex min-h-0 flex-col rounded-xl bg-white shadow-[0_1px_2px_rgb(0_0_0/0.1)]"
        >
            <div className="bg-blue-20 flex items-center justify-between rounded-tl-lg rounded-tr-lg px-4">
                <div className="mr-5 py-1.5 text-sm font-semibold">Акустики</div>
                <div className="py-1.5 text-xs text-gray-500">{entries.length}</div>
            </div>
            <div className="my-1 max-h-50 min-h-50 flex-1 overflow-y-auto p-2">
                {entries.length === 0 ? (
                    <div className="px-2 text-sm text-gray-500 italic">Нет выбранных записей</div>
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
