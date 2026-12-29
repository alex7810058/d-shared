import {useEffect, useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import {TabsContent} from '@/shared/ui/tabs'

import {useAssemblies} from '../../../hooks/useAssemblies'
import {useCapabilities} from '../../../hooks/useCapabilities'
import {useGraphRequests} from '../../../hooks/useGraphRequests'
import {useOperationsAcousticsSelection} from '../../../hooks/useOperationsAcousticsSelection'
import {
    initialStateInfo,
    type RequestLogEntry,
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
    const [logEntries, setLogEntries] = useState<RequestLogEntry[]>([])

    const selectedEntry = entries.find((e) => e.key === selectedEntryKey) ?? null
    const selectedAssembly =
        assembliesList.find((a) => a.id === selectedAssemblyId) ?? null

    // Сбрасываем выделение, если запись исчезла из списка
    useEffect(() => {
        if (selectedEntryKey !== null && !entries.some((e) => e.key === selectedEntryKey)) {
            setSelectedEntryKey(null)
        }
    }, [entries, selectedEntryKey])

    const graphs = useGraphRequests({
        uid,
        unitId,
        selectedEntry,
        selectedAssembly,
        capabilities,
        onLogEntry: (entry) => setLogEntries((prev) => [...prev, entry]),
        onStateInfo: setStateInfo,
    })

    function handleSaveLogs() {
        if (logEntries.length === 0) return
        const data = JSON.stringify(logEntries, null, 2)
        const blob = new Blob([data], {type: 'application/json'})
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        const now = new Date()
        const dateStr = now.toISOString().slice(0, 16).replace('T', '_').replace(':', '-')
        a.download = `SP_requests_${dateStr}.json`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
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
                                onStart={() => void graphs.runRequest(graphs.displayType1, 1)}
                                startDisabled={graphs.startDisabled1}
                                isPending={graphs.req1.isPending}
                                graphData={graphs.graph1.graphData}
                                yLabel={graphs.graph1.yLabel}
                            />
                            <CalculationsGraphPanel
                                value={graphs.displayType2}
                                onChange={(v) => graphs.changeDisplayType(2, v)}
                                onStart={() => void graphs.runRequest(graphs.displayType2, 2)}
                                startDisabled={graphs.startDisabled2}
                                isPending={graphs.req2.isPending}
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
                            selectedKey={selectedEntryKey}
                            onSelect={setSelectedEntryKey}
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
                            onSelect={setSelectedAssemblyId}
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
