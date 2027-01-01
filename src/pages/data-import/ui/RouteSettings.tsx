import {ArrowDownToLine, ArrowUpFromLine} from 'lucide-react'
import {useId} from 'react'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {SelectField} from '@/shared/ui/select-field'

import type {DataImportPageModel} from '../hooks/useDataImport'
import type {RouteExchangeModel} from '../hooks/useRouteExchange'
import type {RouteTaskModel} from '../hooks/useRouteTask'
import {RouteExchangeResult} from './RouteExchangeResult'
import {RouteTaskFileActions} from './RouteTaskFileActions'
import {Std3300ConnectionState} from './Std3300ConnectionState'
import {StdUsbConnectionState} from './StdUsbConnectionState'

const channelOptions = [
    {value: '1', label: '1 канал'},
    {value: '2', label: '2 канала'},
]

export function RouteSettings({
    model,
    exchange,
    task,
}: {
    model: DataImportPageModel
    exchange: RouteExchangeModel
    task: RouteTaskModel
}) {
    const channelsId = useId()
    const isStd3300 = model.family === 'STD3300'
    // Во время обновления реестра семейство может кратковременно пропасть.
    const commandsFirst = isStd3300 || model.family === null
    const commands = (
        <div
            className={cn(
                'flex flex-wrap gap-2',
                isStd3300 && 'bg-surface sticky top-0 z-20 shrink-0',
            )}
            aria-label="Команды обмена маршрутами"
        >
            <Button size="sm" disabled={!exchange.canSend} onClick={exchange.send}>
                <ArrowUpFromLine aria-hidden="true" />
                Маршрут в анализатор
            </Button>
            <Button
                size="sm"
                variant="outline"
                disabled={!exchange.canRead}
                onClick={exchange.read}
            >
                <ArrowDownToLine aria-hidden="true" />
                Маршрут из анализатора
            </Button>
        </div>
    )
    return (
        <aside
            className={cn(
                'bg-surface min-w-0 rounded p-4',
                isStd3300
                    ? 'flex max-h-dvh min-h-0 flex-col gap-4 overflow-y-auto xl:max-h-full'
                    : 'space-y-4',
            )}
            aria-label="Команды анализатора"
        >
            {commandsFirst && commands}
            <div className="shrink-0 space-y-4">
                {model.family === 'STD500' ? (
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={!exchange.canPreview}
                        onClick={exchange.check}
                    >
                        Проверить маршрут
                    </Button>
                ) : null}
                {model.family === 'STD500' ? (
                    <StdUsbConnectionState message={model.std500Connection} />
                ) : model.std3300Connection ? (
                    <Std3300ConnectionState connection={model.std3300Connection} />
                ) : model.selectedAnalyzerId && !model.device?.deviceKey ? (
                    <DataState title="Анализатор не подключён" />
                ) : null}
                {exchange.capabilitiesLoading && (
                    <DataState tone="loading" title="Проверка возможностей обмена…" />
                )}
                {exchange.capabilitiesError ? (
                    <DataState
                        tone="error"
                        title="Не удалось проверить возможности обмена"
                        action={
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={exchange.retryCapabilities}
                            >
                                Повторить проверку
                            </Button>
                        }
                    />
                ) : (
                    (model.device?.deviceKey || model.family === 'STD500') &&
                    !exchange.capabilitiesLoading && (
                        <div className="text-ink-muted space-y-1 text-xs">
                            {!exchange.uploadSupported && <p>Запись маршрута недоступна.</p>}
                            {exchange.legacyUploadNotice && <p>{exchange.legacyUploadNotice}</p>}
                            {!exchange.inventorySupported && <p>Чтение маршрутов недоступно.</p>}
                        </div>
                    )
                )}
                {exchange.channelModeSupported && (
                    <label className="grid gap-1 text-sm" htmlFor={channelsId}>
                        Каналы
                        <SelectField
                            id={channelsId}
                            size="sm"
                            value={String(exchange.usedChannels)}
                            onValueChange={(value) =>
                                exchange.setUsedChannels(value === '2' ? 2 : 1)
                            }
                            options={channelOptions}
                            disabled={exchange.busy}
                        />
                    </label>
                )}
                {(isStd3300 || model.family === 'STD500') && (
                    <RouteTaskFileActions
                        key={model.family}
                        task={task}
                        exchangeBusy={exchange.busy}
                        analyzerName={isStd3300 ? 'СТД-3300' : 'СТД-500'}
                    />
                )}
            </div>
            {!commandsFirst && commands}
            <RouteExchangeResult exchange={exchange} />
        </aside>
    )
}
