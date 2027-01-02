import {useState} from 'react'

import {Input} from '@/shared/ui/input.tsx'
import {TabsContent} from '@/shared/ui/tabs'

import {useAssemblies} from '../../../hooks/useAssemblies'
import {useCalculationSelection} from '../../../hooks/useCalculationSelection'
import {useCapabilities} from '../../../hooks/useCapabilities'
import {useGraphRequests} from '../../../hooks/useGraphRequests'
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
    const {
        uid,
        unitId,
        canonical,
        aggregateEntries,
        entries,
        selectedKeys: checkedEntryKeys,
        toggle: toggleEntryCheck,
    } = useCalculationSelection()

    const assembliesQuery = useAssemblies()
    const assembliesList = assembliesQuery.data ?? []

    const capabilities = useCapabilities()

    const [selectedEntryKey, setSelectedEntryKey] = useState<string | null>(null)
    const [selectedAssemblyId, setSelectedAssemblyId] = useState<number | null>(null)

    const activeEntryKey =
        selectedEntryKey !== null && entries.some((e) => e.key === selectedEntryKey)
            ? selectedEntryKey
            : null
    const selectedEntry = entries.find((e) => e.key === activeEntryKey) ?? null
    const selectedAssembly = assembliesList.find((a) => a.id === selectedAssemblyId) ?? null
    const assemblySelectionError =
        selectedAssemblyId !== null && !assembliesQuery.isPending && !selectedAssembly
            ? (assembliesQuery.error ??
              new Error('Выбранная сборка отсутствует в каталоге. Перечитайте каталог и выберите её заново.'))
            : null

    const graphs = useGraphRequests({
        uid,
        unitId,
        selectedEntry: assemblySelectionError ? null : selectedEntry,
        selectedAssembly,
        capabilities,
    })

    function handleSelectEntry(key: string) {
        setSelectedEntryKey(key)
    }

    function handleSelectAssembly(id: number | null) {
        if (id !== null) {
            const assembly = assembliesList.find((item) => item.id === id)
            if (!assembly || !assembly.configurationSupported) return
        }
        setSelectedAssemblyId(id)
    }

    async function handleRetry() {
        const [capabilitiesResult, canonicalResult, assembliesResult] = await Promise.all([
            capabilities.refetch(),
            canonical.refetch(),
            assembliesQuery.refetch(),
        ])
        if (capabilitiesResult.error || canonicalResult.error || assembliesResult.error) return
        await graphs.refreshGraphs()
    }

    const selectionError =
        !canonical.isPending && !canonical.error && entries.length !== aggregateEntries.length
            ? new Error(
                  'Выбранные записи отсутствуют в canonical-каталоге по uid. Перечитайте данные и выберите запись заново.',
              )
            : null
    const requestError =
        graphs.error1 ?? graphs.error2 ?? assemblySelectionError ?? capabilities.error
    const catalogError =
        canonical.error ??
        (canonical.errors.length > 0
            ? new Error(canonical.errors[0]?.message ?? 'Не удалось загрузить canonical-каталог')
            : null)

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
                                error={graphs.graph1.error}
                            />
                            <CalculationsGraphPanel
                                value={graphs.displayType2}
                                onChange={(v) => graphs.changeDisplayType(2, v)}
                                isPending={graphs.pending2}
                                graphData={graphs.graph2.graphData}
                                yLabel={graphs.graph2.yLabel}
                                error={graphs.graph2.error}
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
                            onToggleCheck={toggleEntryCheck}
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
                            status={graphs.stateInfo.status}
                            runId={graphs.stateInfo.runId}
                            cacheRetained={graphs.stateInfo.cacheRetained}
                            saveSupported={graphs.stateInfo.saveSupported}
                            failuresCount={graphs.stateInfo.failuresCount}
                            displayStatus={graphs.stateInfo.displayStatus}
                            displayReason={graphs.stateInfo.displayReason}
                            error={requestError ?? selectionError ?? catalogError}
                            onRetry={() => void handleRetry()}
                        />
                    </div>
                </div>
            </div>
        </TabsContent>
    )
}
