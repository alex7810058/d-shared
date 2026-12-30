import {ListX, Minus, Plus, Trash2} from 'lucide-react'
import {useState, type Dispatch, type ReactNode, type SetStateAction} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import {useAcousticDeletion} from '@/features/measurement-selection/hooks/useAcousticDeletion'
import {useSpectraSelection} from '@/features/measurement-selection/hooks/useSpectraSelection'
import type {AcousticPeriod, SpectraEntry} from '@/features/measurement-selection/model/spectra'
import {
    acousticPeriodKey,
    describeAcousticRecord,
} from '@/features/measurement-selection/utils/utils'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {TabsContent} from '@/shared/ui/tabs'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import {useCanonicalAcoustics} from '../../../hooks/useCanonicalAcoustics.ts'
import {useOperationsAcousticsSelection} from '../../../hooks/useOperationsAcousticsSelection.ts'
import {useOperationsSpectraViewSet} from '../../../hooks/useOperationsSpectraViewSet.ts'
import {
    canonicalPeriodKey,
    type OperationsSpectraEntry,
} from '../../../model/canonical-acoustics.ts'
import {ScalarSetpointsDialog} from './ScalarSetpointsDialog.tsx'

/** Вкладка «Акустики»: canonical-каталог по uid и выбор точных записей для расчётов. */
export function OperationsAcousticsTab() {
    const equipment = useEquipmentSelection()
    const uid = equipment.selected?.kind === 'unit' ? Number(equipment.selected.sourceId) : 0
    const unitId = equipment.selected?.unitId
    const name = equipment.selected?.kind === 'unit' ? equipment.selected.name : ''

    const [periodKey, setPeriodKey] = useState<string | null>(null)
    const [scalarDetails, setScalarDetails] = useState<{
        record: OperationsSpectraEntry
        trigger: HTMLButtonElement
    } | null>(null)
    const [deleteError, setDeleteError] = useState<string | null>(null)
    const entries = useOperationsAcousticsSelection((state) => state.entries)
    const setEntries = useOperationsAcousticsSelection((state) => state.setEntries)
    const canonical = useCanonicalAcoustics(uid, name)

    const activePeriodKey =
        periodKey !== null &&
        canonical.periods.some((period) => canonicalPeriodKey(period) === periodKey)
            ? periodKey
            : null
    const visibleEntries =
        activePeriodKey === null
            ? canonical.entries
            : canonical.entries.filter(
                  (entry) => canonicalPeriodKey(entry.period) === activePeriodKey,
              )
    const measuredSelection = useSpectraSelection(visibleEntries.map((entry) => entry.key))
    const selected = visibleEntries.filter((entry) => measuredSelection.keys.has(entry.key))
    const canDeleteRecords =
        selected.length > 0 && selected.every((entry) => entry.source === 'savedMeasurements')
    const viewSet = useOperationsSpectraViewSet(uid, entries, setEntries, selected)

    const deletionPeriods = canonical.periods.filter(
        (period) => period.source === 'savedMeasurements',
    ) as unknown as AcousticPeriod[]
    const deletionEntries = canonical.entries.filter(
        (entry) => entry.source === 'savedMeasurements',
    ) as unknown as SpectraEntry[]
    const deletion = useAcousticDeletion(
        uid,
        unitId,
        'savedMeasurements',
        deletionPeriods,
        deletionEntries,
        setEntries as unknown as Dispatch<SetStateAction<SpectraEntry[]>>,
    )

    function selectPeriod(key: string | null) {
        setPeriodKey(key)
        measuredSelection.reset()
    }

    function activateMeasured(key: string, trigger: HTMLButtonElement) {
        const entry = visibleEntries.find((item) => item.key === key)
        if (!entry) return
        if (entry.recordKind === 'scalar') setScalarDetails({record: entry, trigger})
        else viewSet.addEntries([entry])
    }

    async function deleteRecords() {
        if (!canDeleteRecords) return
        const keys = [...measuredSelection.keys]
        try {
            const draft = await deletion.records.prepare(keys)
            if (!window.confirm('Удалить выбранные сохранённые записи?')) return
            await deletion.records.apply(draft)
            measuredSelection.reset()
            await canonical.refetch()
            setDeleteError(null)
        } catch (error) {
            setDeleteError(error instanceof Error ? error.message : String(error))
        }
    }

    async function deletePeriod() {
        if (activePeriodKey === null) return
        const period = canonical.periods.find(
            (item) => canonicalPeriodKey(item) === activePeriodKey,
        )
        if (!period || period.source !== 'savedMeasurements') return
        try {
            const key = acousticPeriodKey(period as unknown as AcousticPeriod)
            const draft = await deletion.dates.prepare([key])
            if (!window.confirm('Удалить выбранный период сохранённых измерений?')) return
            await deletion.dates.apply(draft)
            selectPeriod(null)
            await canonical.refetch()
            setDeleteError(null)
        } catch (error) {
            setDeleteError(error instanceof Error ? error.message : String(error))
        }
    }

    return (
        <TabsContent value="acoustics" className="h-full min-h-0">
            <TooltipProvider>
                <div className="flex h-full min-h-0 flex-col gap-3">
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xl leading-[27px] font-semibold">{name}</h4>
                        <fieldset aria-label="Действия с набором просмотра" className="flex gap-2">
                            <SelectionButton
                                label="Добавить выбранные записи"
                                disabled={!viewSet.canAdd}
                                onClick={viewSet.addSelected}
                            >
                                <Plus className="size-6" />
                            </SelectionButton>
                            <SelectionButton
                                label="Убрать выбранные записи из просмотра"
                                disabled={!viewSet.selection.keys.size}
                                onClick={viewSet.removeSelected}
                            >
                                <Minus className="size-6" />
                            </SelectionButton>
                            <SelectionButton
                                label="Убрать всё из просмотра"
                                disabled={viewSet.entries.length === 0}
                                onClick={viewSet.removeAll}
                            >
                                <ListX className="size-6" />
                            </SelectionButton>
                        </fieldset>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant={activePeriodKey === null ? 'default' : 'outline'}
                            onClick={() => selectPeriod(null)}
                        >
                            Все даты
                        </Button>
                        {canonical.periods.map((period) => {
                            const key = canonicalPeriodKey(period)
                            return (
                                <Button
                                    key={key}
                                    type="button"
                                    size="sm"
                                    variant={activePeriodKey === key ? 'default' : 'outline'}
                                    onClick={() => selectPeriod(key)}
                                >
                                    {period.ts} · {period.source}
                                    {period.recordCount !== undefined ? ` · ${period.recordCount}` : ''}
                                </Button>
                            )
                        })}
                        {activePeriodKey !== null &&
                            canonical.periods.find(
                                (period) => canonicalPeriodKey(period) === activePeriodKey,
                            )?.source === 'savedMeasurements' && (
                                <SelectionButton
                                    label="Удалить выбранный период"
                                    disabled={!deletion.dates.ready || deletion.dates.busy}
                                    onClick={() => void deletePeriod()}
                                >
                                    <Trash2 className="size-5" />
                                </SelectionButton>
                            )}
                    </div>

                    {deleteError && <div className="text-sm text-red-600">{deleteError}</div>}
                    {canonical.isPending && (
                        <div className="text-sm text-gray-500">Загрузка canonical-каталога…</div>
                    )}
                    {canonical.error && (
                        <div className="flex items-center gap-3 text-sm text-red-600">
                            <span>
                                {canonical.error instanceof Error
                                    ? canonical.error.message
                                    : String(canonical.error)}
                            </span>
                            <Button type="button" size="sm" onClick={() => void canonical.refetch()}>
                                Повторить
                            </Button>
                        </div>
                    )}

                    <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
                        <section className="flex min-h-0 flex-col rounded-lg bg-gray-5 p-3">
                            <div className="mb-2 flex items-center justify-between">
                                <h5 className="font-semibold">Каталог по UID</h5>
                                <SelectionButton
                                    label="Удалить выбранные сохранённые записи"
                                    disabled={
                                        !deletion.records.ready ||
                                        deletion.records.busy ||
                                        !canDeleteRecords
                                    }
                                    onClick={() => void deleteRecords()}
                                >
                                    <Trash2 className="size-5" />
                                </SelectionButton>
                            </div>
                            <div className="min-h-0 flex-1 overflow-y-auto">
                                {visibleEntries.length === 0 ? (
                                    <div className="p-2 text-sm text-gray-500 italic">
                                        Нет записей для выбранного периода
                                    </div>
                                ) : (
                                    <ul className="space-y-1">
                                        {visibleEntries.map((entry) => (
                                            <li
                                                key={entry.key}
                                                className="flex items-center gap-2 rounded px-2 py-1 hover:bg-gray-10"
                                            >
                                                <Checkbox
                                                    checked={measuredSelection.keys.has(entry.key)}
                                                    onClick={(event) =>
                                                        measuredSelection.select(entry.key, event, true)
                                                    }
                                                    aria-label={`Отметить ${describeAcousticRecord(entry)}`}
                                                />
                                                <button
                                                    type="button"
                                                    className="min-w-0 flex-1 text-left"
                                                    onClick={(event) =>
                                                        measuredSelection.select(entry.key, event)
                                                    }
                                                    onDoubleClick={(event) =>
                                                        activateMeasured(entry.key, event.currentTarget)
                                                    }
                                                >
                                                    <div className="truncate text-sm font-medium">
                                                        {describeAcousticRecord(entry)}
                                                    </div>
                                                    <div className="truncate text-xs text-gray-500">
                                                        {entry.period.source} · {entry.period.ts}
                                                    </div>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </section>

                        <section className="flex min-h-0 flex-col rounded-lg bg-gray-5 p-3">
                            <h5 className="mb-2 font-semibold">Выбранные акустические данные</h5>
                            <div className="min-h-0 flex-1 overflow-y-auto">
                                {viewSet.entries.length === 0 ? (
                                    <div className="p-2 text-sm text-gray-500 italic">
                                        Нет выбранных записей
                                    </div>
                                ) : (
                                    <ul className="space-y-1">
                                        {viewSet.entries.map((entry) => (
                                            <li
                                                key={entry.key}
                                                className="flex items-center gap-2 rounded px-2 py-1"
                                            >
                                                <Checkbox
                                                    checked={viewSet.selection.keys.has(entry.key)}
                                                    onClick={(event) =>
                                                        viewSet.selection.select(entry.key, event, true)
                                                    }
                                                    aria-label={`Отметить ${describeAcousticRecord(entry)}`}
                                                />
                                                <button
                                                    type="button"
                                                    className="min-w-0 flex-1 text-left"
                                                    onClick={() => viewSet.selectViewedEntry(entry.key)}
                                                >
                                                    <div className="truncate text-sm font-medium">
                                                        {describeAcousticRecord(entry)}
                                                    </div>
                                                    <div className="truncate text-xs text-gray-500">
                                                        {entry.aggregateName} · {entry.period.ts}
                                                    </div>
                                                </button>
                                                <SelectionButton
                                                    label="Убрать запись из просмотра"
                                                    onClick={() => viewSet.removeEntry(entry.key)}
                                                >
                                                    <Minus className="size-5" />
                                                </SelectionButton>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </TooltipProvider>
            {scalarDetails && (
                <ScalarSetpointsDialog
                    record={scalarDetails.record}
                    trigger={scalarDetails.trigger}
                    onClose={() => setScalarDetails(null)}
                />
            )}
        </TabsContent>
    )
}

function SelectionButton({
    label,
    disabled,
    onClick,
    children,
}: {
    label: string
    disabled?: boolean
    onClick: () => void
    children: ReactNode
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span className="inline-flex">
                    <Button
                        type="button"
                        aria-label={label}
                        size="icon-xs"
                        variant="ghost"
                        className="text-icon"
                        disabled={disabled}
                        onClick={onClick}
                    >
                        {children}
                    </Button>
                </span>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    )
}
