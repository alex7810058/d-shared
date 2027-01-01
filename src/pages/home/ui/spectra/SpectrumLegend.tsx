import {useHierarchyNames} from '@/entities/application-settings'
import {
    describeAcousticPeriod,
    describeAcousticRecord,
    type SpectraEntry,
} from '@/features/measurement-selection'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'

type LegendRow = {
    key: string
    color: string
    label: string
    status?: string
    entry: SpectraEntry
}

const legendColumns = 'grid-cols-[0.75rem_minmax(0,1fr)_2.25rem_4.4rem]'

/** Показывает кривые и позволяет выбрать активную запись. */
export function SpectrumLegend({
    rows,
    activeKey,
    onSelectEntry,
    listLabel = 'Кривые выбранных спектров',
}: {
    rows: LegendRow[]
    activeKey: string
    onSelectEntry: (key: string) => void
    listLabel?: string
}) {
    const {unit} = useHierarchyNames()
    return (
        <div className="min-w-0">
            <div
                aria-hidden="true"
                className={cn(
                    'text-gray-70 border-gray-10 grid gap-1 border-b px-1.5 py-1 text-xs',
                    legendColumns,
                )}
            >
                <span className="col-span-2 truncate" title={unit}>
                    {unit}
                </span>
                <span>Опора</span>
                <span>Дата</span>
            </div>
            <ul aria-label={listLabel} className="max-h-44 min-w-0 overflow-auto">
                {rows.map(({key, color, label, status, entry}) => (
                    <li key={key} className="border-gray-10 border-b last:border-b-0">
                        <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            aria-pressed={key === activeKey}
                            aria-label={status ? `${label} · ${status}` : label}
                            title={label}
                            onClick={() => onSelectEntry(key)}
                            className={cn(
                                'grid h-auto min-h-7 w-full items-start gap-x-1 gap-y-0.5 rounded-none px-1.5 py-1.5 text-left font-normal whitespace-normal hover:bg-accent-10',
                                legendColumns,
                                key === activeKey && 'bg-blue-20 hover:bg-blue-20',
                            )}
                        >
                            <span
                                aria-hidden="true"
                                className="mt-2 border-t-2"
                                style={{borderColor: color}}
                            />
                            <span className="min-w-0 truncate">{entry.aggregateName}</span>
                            <span className="tabular-nums">{entry.pointNo}</span>
                            <span className="min-w-0 tabular-nums">
                                {describeAcousticPeriod(entry.period)}
                            </span>
                            <span className="text-gray-70 col-span-4 truncate pl-5">
                                {describeAcousticRecord(entry)}
                            </span>
                            {status && (
                                <span className="text-gray-70 col-span-4 pl-5">{status}</span>
                            )}
                        </Button>
                    </li>
                ))}
            </ul>
        </div>
    )
}
