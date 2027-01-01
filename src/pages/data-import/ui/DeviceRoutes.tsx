import {cn} from '@/shared/lib/utils'

import type {DataImportPageModel} from '../hooks/useDataImport'
import type {FalconCollectModel} from '../hooks/useFalconCollect'
import type {RouteExchangeModel} from '../hooks/useRouteExchange'
import type {RouteTaskModel} from '../hooks/useRouteTask'
import {FalconRouteSettings} from './FalconRouteSettings'
import {RouteSelectionPanel} from './RouteSelectionPanel'
import {RouteSettings} from './RouteSettings'
import {Std510RouteSettings} from './Std510RouteSettings'

export function DeviceRoutes({
    model,
    task,
    exchange,
    falconCollect,
    onFalconRouteWritten,
}: {
    model: DataImportPageModel
    task: RouteTaskModel
    exchange: RouteExchangeModel
    falconCollect: FalconCollectModel
    onFalconRouteWritten: (location: string) => void
}) {
    const isStd3300 = model.family === 'STD3300'
    return (
        <section
            aria-label="Маршруты прибора"
            className={cn(
                'grid items-start gap-2 xl:grid-cols-2',
                isStd3300 && 'xl:h-full xl:grid-rows-[minmax(0,1fr)]',
            )}
        >
            <div className={cn('min-w-0', isStd3300 && 'xl:max-h-full xl:overflow-y-auto')}>
                <RouteSelectionPanel model={model} task={task} />
            </div>
            {model.family === 'STD510' ? (
                <Std510RouteSettings
                    task={task}
                    exchangeBusy={exchange.busy}
                    targetDeviceTypeCode={model.targetDeviceTypeCode}
                    connectionMessage={model.std510Connection}
                />
            ) : model.family === 'FALCON' ? (
                <FalconRouteSettings
                    task={task}
                    targetDeviceTypeCode={model.targetDeviceTypeCode}
                    collect={falconCollect}
                    onRouteWritten={onFalconRouteWritten}
                />
            ) : (
                <RouteSettings model={model} exchange={exchange} task={task} />
            )}
        </section>
    )
}
