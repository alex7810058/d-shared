import {useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import {Input} from '@/shared/ui/input.tsx'
import {TabsContent} from '@/shared/ui/tabs'

import {useAssemblies} from '../../../hooks/useAssemblies'
import {useCapabilities} from '../../../hooks/useCapabilities'
import {useCanonicalAcoustics} from '../../../hooks/useCanonicalAcoustics'
import {useGraphRequests} from '../../../hooks/useGraphRequests'
import {useOperationsAcousticsSelection} from '../../../hooks/useOperationsAcousticsSelection'
import {initialStateInfo, type StateInfo} from '../../../model/calculations-graph'
import {resolveCanonicalEntries} from '../../../model/canonical-acoustics'
import {filterEntriesForAggregate} from '../../../utils/aggregate-filter'
import {CalculationsAcousticsPanel} from './CalculationsAcousticsPanel'
import {CalculationsAssembliesPanel} from './CalculationsAssembliesPanel'
import {CalculationsGraphPanel} from './CalculationsGraphPanel'
import {CalculationsStatePanel} from './CalculationsStatePanel'
import {CalculationsToolbar} from './CalculationsToolbar'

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
    const canonical = useCanonicalAcoustics(uid, selected?.name ?? '')
    const selectedEntries = filterEntriesForAggregate(allEntries, uid)
    const entries = resolveCanonicalEntries(selectedEntries, canonical.entries)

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
    const selectedAssembly = assembliesList.find((a) => a.id === selectedAssemblyId) ?? null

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
        const assembly = id === null ? null : (assembliesList.find((a) => a.id === id) ?? null)
        if (assembly && !assembly.configurationSupported) return
        setSelectedAssemblyId(id)
        graphs.refreshGraphs({entry: selectedEntry, assembly})
    }

    async function handleRetry() {
        const result = await canonical.refetch()
        if (result.error) return
        const catalog = result.data?.entries ?? []
        const freshEntries = resolveCanonicalEntries(selectedEntries, catalog)
        const freshEntry = freshEntries.find((entry) => entry.key === activeEntryKey) ?? null
        graphs.refreshGraphs({entry: freshEntry, assembly: selectedAssembly})
    }

    const selectionError =
        !canonical.isPending && !canonical.error && entries.length !== selectedEntries.length
            ? new Error(
                  'Выбранные записи отсутствуют в canonical-каталоге по uid. Перечитайте данные и выберите запись заново.',
              )
            : null
    const requestError = graphs.error1 ?? graphs.error2
    const catalogError = canonical.error

    return (
        <TabsContent value="calculations" className="flex h-full w-full flex-col gap-4">
            <div>
                <CalculationsToolbar />
            </div>
            <div className="min-h-0 flex-1">
                <div className="flex h-full gap-4">
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-xl bg-white shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
                        <div className="bg-blue-20 flex h-9 items-center gap-5 overflow-x-hidden rounded-tl-lg rounded-tr-lg px-4">
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">Дата</span>
                                <Input
                                    className="h-6 w-25 border-0 px-2"
                                    defaultValue=""
                                    readOnly={true}
                                />
                            </div>
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">Опора</span>
                                <Input
                                    className="h-6 w-10 justify-center border-0 px-0 text-center"
                                    defaultValue=""
                                    readOnly={true}
                                />
                            </div>
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">СКЗ</span>
                                <Input
                                    className="h-6 w-25 border-0 px-2"
                                    defaultValue=""
                                    readOnly={true}
                                />
                            </div>
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">Среднее</span>
                                <Input
                                    className="h-6 w-25 border-0 px-2"
                                    defaultValue=""
                                    readOnly={true}
                                />
                            </div>
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">Зона</span>
                                <Input
                                    className="h-6 w-25 border-0 px-2"
                                    defaultValue="0"
                                    readOnly={true}
                                />
                            </div>
                        </div>
                        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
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
                        <div className="bg-blue-20 flex h-9 items-center justify-between gap-5 overflow-x-hidden rounded-br-lg rounded-bl-lg px-4">
                            <div className="flex items-center">
                                <span className="mr-2 text-sm font-semibold">МАРКЕР</span>
                            </div>
                            <div className="flex items-center">
                                <span className="mr-6 text-sm font-semibold">Левый</span>
                                <span className="mr-2 text-sm font-semibold">X</span>
                                <Input
                                    className="mr-4 h-6 w-25 border-0 px-2"
                                    defaultValue=""
                                    readOnly={true}
                                />
                                <span className="mr-2 text-sm font-semibold">Y</span>
                                <Input
                                    className="h-6 w-25 border-0 px-2"
                                    defaultValue=""
                                    readOnly={true}
                                />
                            </div>
                            <div className="flex items-center">
                                <span className="mr-6 text-sm font-semibold">Правый</span>
                                <span className="mr-2 text-sm font-semibold">X</span>
                                <Input
                                    className="mr-4 h-6 w-25 border-0 px-2"
                                    defaultValue=""
                                    readOnly={true}
                                />
                                <span className="mr-2 text-sm font-semibold">Y</span>
                                <Input
                                    className="h-6 w-25 border-0 px-2"
                                    defaultValue=""
                                    readOnly={true}
                                />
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
                            error={requestError ?? selectionError ?? catalogError}
                            onRetry={() => void handleRetry()}
                        />
                    </div>
                </div>
            </div>
        </TabsContent>
    )
}
