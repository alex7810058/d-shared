import {ListX, Minus, Plus} from 'lucide-react'
import {useState} from 'react'

import {
    describeAcousticPeriod,
    describeAcousticRecord,
    MeasurementSelection,
    SpectraList,
    useAcousticDeletion,
    useSpectraData,
    useSpectraSelection,
    type AcousticSource,
    type SpectraEntry,
} from '@/features/measurement-selection'
import {useEquipmentSelection} from '@/features/equipment-tree'
import {Button} from '@/shared/ui/button'
import {TabsContent} from '@/shared/ui/tabs'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import {useOperationsAcousticsSelection} from '../../../hooks/useOperationsAcousticsSelection.ts'
import {useOperationsSpectraViewSet} from '../../../hooks/useOperationsSpectraViewSet.ts'
import {ScalarSetpointsDialog} from './ScalarSetpointsDialog.tsx'

/** Вкладка «Акустики»: выбор акустических данных для последующих расчётов. */
export function OperationsAcousticsTab() {
    const equipment = useEquipmentSelection()
    const uid = equipment.selected?.kind === 'unit' ? Number(equipment.selected.sourceId) : 0
    const unitId = equipment.selected?.unitId
    const name = equipment.selected?.kind === 'unit' ? equipment.selected.name : ''

    const [preferredSource, setSource] = useState<AcousticSource>('savedMeasurements')
    const source = unitId ? preferredSource : 'archive'
    const [scalarDetails, setScalarDetails] = useState<{
        record: SpectraEntry
        trigger: HTMLButtonElement
    } | null>(null)
    const entries = useOperationsAcousticsSelection((state) => state.entries)
    const setEntries = useOperationsAcousticsSelection((state) => state.setEntries)
    const data = useSpectraData(uid, name, source === 'savedMeasurements' ? unitId : undefined)
    const deletion = useAcousticDeletion(
        uid,
        unitId,
        source,
        data.periodItems,
        data.measured,
        setEntries,
    )
    const measuredSelection = useSpectraSelection(data.measured.map((entry) => entry.key))
    const selected = data.measured.filter(({key}) => measuredSelection.keys.has(key))
    const viewSet = useOperationsSpectraViewSet(source, entries, setEntries, selected)

    function changeSource(value: string) {
        if (value !== 'archive' && value !== 'savedMeasurements') return
        // useSpectraData автоматически перезапросит данные при смене source/unitId —
        // отдельный reset не требуется. Сбрасываем только локальное выделение.
        measuredSelection.reset()
        viewSet.selection.reset()
        setSource(value)
    }

    function activateMeasured(key: string, trigger: HTMLButtonElement) {
        const entry = data.measured.find((entry) => entry.key === key)
        if (!entry) return
        if (entry.recordKind === 'scalar') setScalarDetails({record: entry, trigger})
        else viewSet.addEntries([entry])
    }

    return (
        <TabsContent value="acoustics" className="h-full min-h-0">
            <MeasurementSelection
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
                                detail: `${entry.aggregateName} · ${describeAcousticPeriod(entry.period)}`,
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
            </MeasurementSelection>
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
    children: React.ReactNode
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
