import {useState} from 'react'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {PageHeader} from '@/shared/ui/page-header'
import {Tabs, TabsContent, SectionTabsList, SectionTabsTrigger} from '@/shared/ui/tabs'

import {useDataImport, type DataImportPageModel} from '../hooks/useDataImport'
import {useFalconCollect} from '../hooks/useFalconCollect'
import {useFalconReception} from '../hooks/useFalconReception'
import {useRouteExchange} from '../hooks/useRouteExchange'
import {useRouteTask} from '../hooks/useRouteTask'
import {AnalyzerSelection} from './AnalyzerSelection'
import {DeviceRoutes} from './DeviceRoutes'
import {FalconReceptionPanel} from './FalconReceptionPanel'
import {ReceptionPreview} from './ReceptionPreview'
import {ReceptionTab} from './ReceptionTab'

export function DataImportPage() {
    const model = useDataImport()
    return <DataImportWorkspace model={model} />
}

function DataImportWorkspace({model}: {model: DataImportPageModel}) {
    const task3300 = useRouteTask(model, {defaultName: 'Маршрут'})
    const task500 = useRouteTask(model, {defaultName: 'Маршрут', limit: 1})
    const task510 = useRouteTask(model, {defaultName: 'Маршрут'})
    const taskFalcon = useRouteTask(model, {defaultName: 'Маршрут'})
    const isFalcon = model.family === 'FALCON'
    const isStd500 = model.family === 'STD500'
    const task = isStd500
        ? task500
        : model.family === 'STD510'
          ? task510
          : isFalcon
            ? taskFalcon
            : task3300
    const exchange = useRouteExchange(model, task)
    const receiving = model.mode === 'receive'
    const boundedRoutes = model.family === 'STD3300' && model.mode === 'routes'
    const [source, setSource] = useState('device')
    const falconCollect = useFalconCollect(isFalcon)
    const falconReception = useFalconReception(
        falconCollect,
        isFalcon && receiving,
        taskFalcon.selected,
    )
    const isStd = isStd500 || model.family === 'STD510' || model.family === 'STD3300'
    return (
        <section
            className={cn(
                'bg-gray-5/50 flex min-h-full min-w-0 flex-col',
                boundedRoutes && 'xl:h-full',
            )}
            aria-label="Приём данных"
        >
            <Tabs
                value={model.mode}
                activationMode="manual"
                onValueChange={(value) => model.update('mode', value)}
                className={cn('flex-1 gap-0', boundedRoutes && 'xl:min-h-0')}
            >
                <PageHeader
                    className="bg-surface shrink-0 px-5 pt-5 pb-3 lg:px-8"
                    rowClassName="items-start gap-4"
                    heading={
                        <div className="min-w-0 flex-1">
                            <h1 className="text-ink-muted mb-2 text-xs">Приём данных</h1>
                            <AnalyzerSelection model={model} />
                        </div>
                    }
                    actions={
                        receiving &&
                        !isStd &&
                        !isFalcon && (
                            <Button size="sm" disabled>
                                Приём
                            </Button>
                        )
                    }
                >
                    <SectionTabsList aria-label="Режим обмена" className="mt-3">
                        <SectionTabsTrigger value="routes">Маршруты</SectionTabsTrigger>
                        <SectionTabsTrigger value="receive">Приём</SectionTabsTrigger>
                    </SectionTabsList>
                </PageHeader>
                <div
                    className={cn('flex flex-1 flex-col p-4 lg:p-6', boundedRoutes && 'xl:min-h-0')}
                >
                    {!receiving && !!model.problems.length && (
                        <div className="mb-4">
                            <DataState
                                tone="partial"
                                title="Часть данных недоступна"
                                action={
                                    <Button variant="outline" size="sm" onClick={model.refresh}>
                                        Повторить загрузку
                                    </Button>
                                }
                            >
                                <ul className="space-y-1">
                                    {model.problems.map((problem) => (
                                        <li key={problem}>{problem}</li>
                                    ))}
                                </ul>
                            </DataState>
                        </div>
                    )}
                    <ReceptionTab
                        model={model}
                        stagedReceptionSupported={exchange.stagedReceptionSupported}
                        std500InteractiveReceptionSupported={
                            exchange.std500InteractiveReceptionSupported
                        }
                        std3300PacketSupported={exchange.receptionPacketSupported}
                        std3300ArchiveReplacementSupported={
                            exchange.receptionArchiveReplacementSupported
                        }
                    >
                        {isFalcon ? (
                            <FalconReceptionPanel
                                collect={falconCollect}
                                reception={falconReception}
                            />
                        ) : (
                            <ReceptionPreview
                                source={source}
                                onSourceChange={setSource}
                                readonlySnapshot={model.hasRouteReception}
                            />
                        )}
                    </ReceptionTab>
                    <TabsContent value="routes" className={cn(boundedRoutes && 'xl:min-h-0')}>
                        <DeviceRoutes
                            model={model}
                            task={task}
                            exchange={exchange}
                            falconCollect={falconCollect}
                            onFalconRouteWritten={falconReception.selectRoute}
                        />
                    </TabsContent>
                </div>
            </Tabs>
        </section>
    )
}
