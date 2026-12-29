import {useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import {TabsContent} from '@/shared/ui/tabs'

import {useAssemblies} from '../../../hooks/useAssemblies'
import {useCapabilities} from '../../../hooks/useCapabilities'
import {useGraphRequests} from '../../../hooks/useGraphRequests'
import {useOperationsAcousticsSelection} from '../../../hooks/useOperationsAcousticsSelection'
import {
    initialStateInfo,
    type StateInfo,
} from '../../../model/calculations-graph'
import {filterEntriesForAggregate} from '../../../utils/aggregate-filter'
import {CalculationsToolbar} from './CalculationsToolbar'
import {CalculationsGraphPanel} from './CalculationsGraphPanel'
import {CalculationsAcousticsPanel} from './CalculationsAcousticsPanel'
import {CalculationsAssembliesPanel} from './CalculationsAssembliesPanel'
import {CalculationsStatePanel} from './CalculationsStatePanel'
import {Input} from "@/shared/ui/input.tsx";

/**
 * Вкладка «Расчёты»: только состояние UI и рендер панелей.
 * Вся бизнес-логика построения запросов и разбора ответов — в чистых .ts-модулях
 * (model/calculations-graph, model/calculations-graph-response) и хуке useGraphRequests,
 * чтобы их можно было покрывать юнит-тестами без JSX.
 */
export function OperationsCalculationsTab() {
    const {selected} = useEquipmentSelection()
    const isUnit = selected?.kind === 'unit'
    const uid = isUnit ? Number(selected.sourceId) : 0
    const unitId = isUnit ? selected.unitId : undefined

    const allEntries = useOperationsAcousticsSelection((s) => s.entries)
    const entries = filterEntriesForAggregate(allEntries, uid, unitId)

    const assembliesQuery = useAssemblies()
    const assembliesList = assembliesQuery.data ?? []

    const capabilities = useCapabilities()

    const [selectedEntryKey, setSelectedEntryKey] = useState<string | null>(null)
    const [checkedEntryKeys, setCheckedEntryKeys] = useState<Set<string>>(new Set())
    const [selectedAssemblyId, setSelectedAssemblyId] = useState<number | null>(null)
    const [stateInfo, setStateInfo] = useState<StateInfo>(initialStateInfo)

    const activeEntryKey =
        selectedEntryKey !== null && entries.some((e) => e.key === selectedEntryKey)
            ? selectedEntryKey
            : null
    const selectedEntry = entries.find((e) => e.key === activeEntryKey) ?? null
    const selectedAssembly =
        assembliesList.find((a) => a.id === selectedAssemblyId) ?? null

    const graphs = useGraphRequests({
        uid,
        unitId,
        selectedEntry,
        selectedAssembly,
        capabilities,
        onStateInfo: setStateInfo,
    })

    function handleSelectEntry(key: string) {
        const entry = entries.find((e) => e.key === key) ?? null
        setSelectedEntryKey(key)
        graphs.refreshGraphs({entry, assembly: selectedAssembly})
    }

    function handleSelectAssembly(id: number | null) {
        const assembly =
            id === null ? null : (assembliesList.find((a) => a.id === id) ?? null)
        setSelectedAssemblyId(id)
        graphs.refreshGraphs({entry: selectedEntry, assembly})
    }

    return (
        <TabsContent value="calculations" className="flex h-full w-full flex-col gap-4">
            <div>
                <CalculationsToolbar />
            </div>
            <div className="min-h-0 flex-1">
                <div className="flex h-full gap-4">
                    <div className="flex min-w-0 min-h-0 flex-1 flex-col rounded-xl bg-white shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
                        <div
                            className="flex h-9 items-center rounded-tl-lg rounded-tr-lg bg-blue-20 px-4 gap-5 overflow-x-hidden">
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">Дата</span>
                                <Input className="h-6 w-25 px-2 border-0" defaultValue="" readOnly={true}/>
                            </div>
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">Опора</span>
                                <Input className="h-6 w-10 px-0 border-0 text-center justify-center" defaultValue=""
                                       readOnly={true}/>
                            </div>
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">СКЗ</span>
                                <Input className="h-6 w-25 px-2 border-0" defaultValue="" readOnly={true}/>
                            </div>
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">Среднее</span>
                                <Input className="h-6 w-25 px-2 border-0" defaultValue="" readOnly={true}/>
                            </div>
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">Зона</span>
                                <Input className="h-6 w-25 px-2 border-0" defaultValue="0" readOnly={true}/>
                            </div>
                        </div>
                        <div className="flex min-w-0 min-h-0 flex-1 flex-col">
                            <CalculationsGraphPanel
                                value={graphs.displayType1}
                                onChange={(v) => graphs.changeDisplayType(1, v)}
                                isPending={graphs.pending1}
                                graphData={graphs.graph1.graphData}
                                yLabel={graphs.graph1.yLabel}
                            />
                            <CalculationsGraphPanel
                                value={graphs.displayType2}
                                onChange={(v) => graphs.changeDisplayType(2, v)}
                                isPending={graphs.pending2}
                                graphData={graphs.graph2.graphData}
                                yLabel={graphs.graph2.yLabel}
                            />
                        </div>
                        <div
                            className="flex h-9 items-center justify-between rounded-bl-lg rounded-br-lg bg-blue-20 px-4 gap-5 overflow-x-hidden">
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">МАРКЕР</span>
                            </div>
                            <div className="flex items-center">
                                <span className="mr-6 text-sm font-semibold">Левый</span>
                                <span className="mr-2 text-sm font-semibold">X</span>
                                <Input className="h-6 w-25 px-2 border-0 mr-4" defaultValue="" readOnly={true}/>
                                <span className="mr-2 text-sm font-semibold">Y</span>
                                <Input className="h-6 w-25 px-2 border-0" defaultValue="" readOnly={true}/>
                            </div>
                            <div className="flex items-center">
                                <span className="mr-6 text-sm font-semibold">Правый</span>
                                <span className="mr-2 text-sm font-semibold">X</span>
                                <Input className="h-6 w-25 px-2 border-0 mr-4" defaultValue="" readOnly={true}/>
                                <span className="mr-2 text-sm font-semibold">Y</span>
                                <Input className="h-6 w-25 px-2 border-0" defaultValue="" readOnly={true}/>
                            </div>
                        </div>
                    </div>

                    <div className="flex h-full min-w-125 flex-col gap-4">
                        <CalculationsAcousticsPanel
                            entries={entries}
                            selectedKey={activeEntryKey}
                            onSelect={handleSelectEntry}
                            checkedKeys={checkedEntryKeys}
                            onToggleCheck={(key, checked) => {
                                setCheckedEntryKeys((prev) => {
                                    const next = new Set(prev)
                                    if (checked) next.add(key)
                                    else next.delete(key)
                                    return next
                                })
                            }}
                        />

                        <CalculationsAssembliesPanel
                            assemblies={assembliesList}
                            isPending={assembliesQuery.isPending}
                            isError={assembliesQuery.isError}
                            onRetry={() => void assembliesQuery.refetch()}
                            selectedId={selectedAssemblyId}
                            onSelect={handleSelectAssembly}
                        />

                        <CalculationsStatePanel
                            isPending={graphs.isPending}
                            status={stateInfo.status}
                            runId={stateInfo.runId}
                            cacheRetained={stateInfo.cacheRetained}
                            saveSupported={stateInfo.saveSupported}
                            failuresCount={stateInfo.failuresCount}
                            displayStatus={stateInfo.displayStatus}
                            displayReason={stateInfo.displayReason}
                        />
                    </div>
                </div>
            </div>
        </TabsContent>
    )
}
