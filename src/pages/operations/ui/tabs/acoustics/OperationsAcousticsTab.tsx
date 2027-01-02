import {ListX, Minus, Plus} from 'lucide-react'
import {useState, type ReactNode} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import {
    SpectraList,
    describeAcousticRecord,
    type AcousticSource,
} from '@/features/measurement-selection'
import {Button} from '@/shared/ui/button'
import {TabsContent} from '@/shared/ui/tabs'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import {useOperationsAcousticDeletion} from '../../../hooks/useOperationsAcousticDeletion'
import {useOperationsAcousticsSelection} from '../../../hooks/useOperationsAcousticsSelection'
import {useOperationsMeasurementData} from '../../../hooks/useOperationsMeasurementData'
import {useOperationsSpectraViewSet} from '../../../hooks/useOperationsSpectraViewSet'
import {useOperationsSpectraSelection} from '../../../hooks/useOperationsSpectraSelection'
import type {OperationsSpectraEntry} from '../../../model/canonical-acoustics'
import {describeOperationsPeriod} from '../../../utils/acoustic-format'
import {parseAggregateUid} from '../../../utils/aggregate-filter'
import {OperationsMeasurementSelection} from './OperationsMeasurementSelection'
import {ScalarSetpointsDialog} from './ScalarSetpointsDialog'

/** Вкладка «Акустики»: выбор акустических данных для последующих расчётов. */
export function OperationsAcousticsTab() {
    const equipment = useEquipmentSelection()
    const uid =
        equipment.selected?.kind === 'unit' ? parseAggregateUid(equipment.selected.sourceId) : 0
    const unitId = equipment.selected?.unitId
    const name = equipment.selected?.kind === 'unit' ? equipment.selected.name : ''

    const [source, setSource] = useState<AcousticSource>(
        unitId ? 'savedMeasurements' : 'archive',
    )
    const [scalarDetails, setScalarDetails] = useState<{
        record: OperationsSpectraEntry
        trigger: HTMLButtonElement
    } | null>(null)
    const entries = useOperationsAcousticsSelection((state) => state.entries)
    const setEntries = useOperationsAcousticsSelection((state) => state.setEntries)
    const data = useOperationsMeasurementData(uid, name, source)
    const deletion = useOperationsAcousticDeletion(
        uid,
        unitId,
        source,
        data.periodItems,
        data.measured,
        setEntries,
    )
    const measuredSelection = useOperationsSpectraSelection(data.measured.map((entry) => entry.key))
    const selected = data.measured.filter(({key}) => measuredSelection.keys.has(key))
    const viewSet = useOperationsSpectraViewSet(uid, entries, setEntries, selected)

    function changeSource(value: string) {
        if (value !== 'archive' && value !== 'savedMeasurements') return
        measuredSelection.reset()
        viewSet.selection.reset()
        setSource(value)
    }

    function activateMeasured(key: string, trigger: HTMLButtonElement) {
        const entry = data.measured.find((item) => item.key === key)
        if (!entry) return
        if (entry.recordKind === 'scalar') setScalarDetails({record: entry, trigger})
        else viewSet.addEntries([entry])
    }

    return (
        <TabsContent value="acoustics" className="h-full min-h-0">
            <OperationsMeasurementSelection
                name={name}
                unitId={unitId}
                source={source}
                onSourceChange={changeSource}
                data={data}
                deletion={deletion}
                selection={measuredSelection}
                onActivate={activateMeasured}
            >
                <TooltipProvider>
                    <div className="mt-3 flex min-h-0 flex-[0.55] flex-col gap-3">
                        <div className="flex shrink-0 flex-wrap items-start justify-between gap-2">
                            <h4 className="text-xl leading-[27px] font-semibold">
                                Выбранные акустические данные
                            </h4>
                            <fieldset
                                aria-label="Действия с набором просмотра"
                                className="flex gap-2"
                            >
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
                        <SpectraList
                            name="Выбранные акустические данные"
                            rows={viewSet.entries.map((entry) => ({
                                key: entry.key,
                                label: describeAcousticRecord(entry),
                                detail: `${entry.aggregateName} · ${describeOperationsPeriod(entry.period)}`,
                                action: (
                                    <SelectionButton
                                        label="Убрать запись из просмотра"
                                        onClick={() => viewSet.removeEntry(entry.key)}
                                    >
                                        <Minus className="size-6" />
                                    </SelectionButton>
                                ),
                            }))}
                            selection={viewSet.selection}
                            showCheckbox={false}
                            className="bg-gray-5 min-h-0 flex-1 rounded-lg p-4 max-sm:max-h-52"
                        />
                    </div>
                </TooltipProvider>
            </OperationsMeasurementSelection>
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
