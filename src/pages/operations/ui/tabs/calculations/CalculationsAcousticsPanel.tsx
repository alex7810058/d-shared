import {
    describeAcousticPeriod,
    describeAcousticRecord,
    type SpectraEntry,
} from '@/features/measurement-selection'
import {cn} from '@/shared/lib/utils'

interface CalculationsAcousticsPanelProps {
    entries: SpectraEntry[]
    selectedKey: string | null
    onSelect: (key: string) => void
}

/** Правая панель «Акустики»: список выбранных записей, одна выбрана. */
export function CalculationsAcousticsPanel({
    entries,
    selectedKey,
    onSelect,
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
                            return (
                                <li key={entry.key}>
                                    <button
                                        type="button"
                                        onClick={() => onSelect(entry.key)}
                                        className={cn(
                                            'w-full rounded-lg px-3 py-2 text-left text-sm transition-colors',
                                            active ? 'bg-blue-20' : 'hover:bg-gray-10',
                                        )}
                                    >
                                        <div className="font-medium">
                                            {describeAcousticRecord(entry)}
                                        </div>
                                        <div className="text-xs text-gray-500">
                                            {entry.aggregateName} ·{' '}
                                            {describeAcousticPeriod(entry.period)}
                                        </div>
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </div>
        </div>
    )
}
