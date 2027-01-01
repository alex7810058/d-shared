import {cn} from '@/shared/lib/utils'
import {Checkbox} from '@/shared/ui/checkbox'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {useTrendSelection} from '../hooks/useTrendSelection'
import {TrendSupportPicker} from './TrendSupportPicker'

/** Отображает выбор опор и рядов, доступных для построения графика. */
export function TrendParameters({
    parametersId,
    parametersOpen,
    group,
    selected,
    selectedSupports,
    selection: {
        supports,
        options,
        hasDefectOptions,
        toggleSupport,
        selectSupport,
        selectSupportRange,
        setParameterChecked,
        selectParameterRange,
    },
}: {
    parametersId: string
    parametersOpen: boolean
    group: string
    selected: string[]
    selectedSupports: number[]
    selection: ReturnType<typeof useTrendSelection>
}) {
    return (
        <div
            id={parametersId}
            inert={!parametersOpen}
            className={cn(
                'grid min-h-0 min-w-0 overflow-hidden lg:grid-rows-[minmax(0,1fr)] motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-200 motion-safe:ease-in-out',
                parametersOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
            )}
        >
            <div className="min-h-0 overflow-hidden">
                <div className="flex h-full min-h-0 flex-col pb-3 lg:w-68 lg:pr-3 lg:pb-0">
                    <div className="bg-background flex min-h-0 min-w-0 flex-1 flex-col gap-3 rounded border p-3 max-lg:max-h-48">
                        {group !== 'Дефекты' && supports.length > 0 && (
                            <TrendSupportPicker
                                supports={supports}
                                selectedSupports={selectedSupports}
                                toggleSupport={toggleSupport}
                                selectSupport={selectSupport}
                                selectSupportRange={selectSupportRange}
                            />
                        )}
                        <p className="text-sm font-medium">
                            {group === 'Дефекты' ? 'Состояния' : 'Параметры'}
                        </p>
                        {options.length > 0 && (
                            <ScrollArea
                                orientation="vertical"
                                className="min-h-0 flex-1"
                                viewportClassName="overscroll-contain"
                                viewportProps={{'aria-label': 'Список показателей'}}
                                contentClassName="grid px-1 py-1"
                            >
                                {options.map((item) => (
                                    <label
                                        key={item.key}
                                        title={item.label}
                                        className="hover:bg-accent-10 flex min-h-9 w-full cursor-pointer items-start gap-2 rounded px-2 py-2 text-sm select-none"
                                        onClickCapture={(event) =>
                                            selectParameterRange(event, item.key)
                                        }
                                    >
                                        <Checkbox
                                            checked={selected.includes(item.key)}
                                            onCheckedChange={(checked) =>
                                                setParameterChecked(item.key, checked)
                                            }
                                        />
                                        {'shortLabel' in item && typeof item.shortLabel === 'string'
                                            ? item.shortLabel
                                            : item.label}
                                    </label>
                                ))}
                            </ScrollArea>
                        )}
                        {group !== 'Дефекты' && !selectedSupports.length && (
                            <p className="text-muted-foreground text-sm">
                                {supports.length
                                    ? 'Выберите опоры'
                                    : 'Параметры этой группы не найдены'}
                            </p>
                        )}
                        {group === 'Дефекты' && !hasDefectOptions && (
                            <p className="text-muted-foreground text-sm">
                                Состояния за выбранный период не найдены
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
