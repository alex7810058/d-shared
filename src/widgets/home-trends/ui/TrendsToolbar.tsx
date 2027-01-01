import {ChevronRight} from 'lucide-react'
import {useId} from 'react'
import {Controller} from 'react-hook-form'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {ChartControlsHelp} from '@/shared/ui/chart-controls-help'
import {Checkbox} from '@/shared/ui/checkbox'
import {DateRangePicker} from '@/shared/ui/date-range-picker'
import {Label} from '@/shared/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import type {useTrendForecast} from '../hooks/useTrendForecast'
import type {useTrendsForm} from '../hooks/useTrendsForm'
import type {useTrendsWorkspaceControls} from '../hooks/useTrendsWorkspaceControls'
import {trendGroups} from '../model/trend-preferences'

/** Отображает фильтры истории и элементы управления графиком. */
export function TrendsToolbar({
    forecast,
    form: {
        control,
        start,
        end,
        group,
        showSmoothed,
        setShowSmoothed,
        showForecast,
        setShowForecast,
        setDate,
    },
    workspace: {
        parametersId,
        parametersOpen,
        setParametersOpen,
        onCloseAutoFocus,
        onPointerDownOutside,
    },
    hasData,
    resetSelection,
}: {
    form: ReturnType<typeof useTrendsForm>
    forecast: ReturnType<typeof useTrendForecast>
    workspace: Omit<ReturnType<typeof useTrendsWorkspaceControls>, 'rootRef'>
    hasData: boolean
    resetSelection: () => void
}) {
    const showSmoothedId = useId()
    const showForecastId = useId()
    const parametersLabel = group === 'Дефекты' ? 'состояния' : 'параметры'
    const toggleLabel = `${parametersOpen ? 'Свернуть' : 'Показать'} ${parametersLabel}`

    return (
        <div className="flex shrink-0 flex-wrap items-end gap-4">
            <DateRangePicker
                value={start ? {from: start, to: end ?? undefined} : undefined}
                onCloseAutoFocus={onCloseAutoFocus}
                onPointerDownOutside={onPointerDownOutside}
                onChange={(range) => {
                    setDate('start', range?.from)
                    setDate('end', range?.to)
                    resetSelection()
                }}
            />
            <Controller
                control={control}
                name="group"
                render={({field}) => (
                    <div className="grid gap-1">
                        <span className="text-sm">Группа</span>
                        <Select
                            value={field.value}
                            onValueChange={(value) => {
                                field.onChange(value)
                                resetSelection()
                            }}
                        >
                            <SelectTrigger aria-label="Группа" className="w-48">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent
                                className="select-none"
                                onCloseAutoFocus={onCloseAutoFocus}
                                onPointerDownOutside={onPointerDownOutside}
                            >
                                {trendGroups.map((group) => (
                                    <SelectItem
                                        key={group}
                                        value={group}
                                        className={
                                            group === 'Дефекты' ? 'font-semibold' : undefined
                                        }
                                    >
                                        {group}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
            />
            {hasData && (
                <TooltipProvider delayDuration={300}>
                    <div className="flex flex-wrap items-center gap-3">
                        <ChartControlsHelp
                            controls={[
                                ['H', 'Скрыть или показать параметры'],
                                ['← / →', 'Предыдущая или следующая точка'],
                                ['Ctrl + ← / →', 'Переход на 10 точек'],
                                ['Home / End', 'Первая или последняя видимая точка'],
                                ['↑ / ↓', 'Масштаб по вертикали'],
                                ['Ctrl + ↑ / ↓', 'Выбор линии в легенде'],
                                ['Escape', 'Сброс диапазона по времени'],
                                ['Shift + Escape', 'Сброс вертикального масштаба'],
                                ['Enter', 'Выбор границ диапазона на графике'],
                            ]}
                            description="Для увеличения участка выделите его мышью."
                        />
                        <Label
                            htmlFor={showSmoothedId}
                            className="cursor-pointer whitespace-nowrap"
                        >
                            <Checkbox
                                id={showSmoothedId}
                                checked={showSmoothed}
                                onCheckedChange={(checked) => setShowSmoothed(checked === true)}
                            />
                            Показывать СКЗ
                        </Label>
                        <Label
                            htmlFor={showForecastId}
                            className={cn(
                                'whitespace-nowrap',
                                forecast.disabledReason
                                    ? 'cursor-not-allowed text-muted-foreground'
                                    : 'cursor-pointer',
                            )}
                            title={forecast.disabledReason || undefined}
                        >
                            <Checkbox
                                id={showForecastId}
                                disabled={!!forecast.disabledReason}
                                aria-description={forecast.disabledReason || undefined}
                                checked={!forecast.disabledReason && showForecast}
                                onCheckedChange={(checked) => setShowForecast(checked === true)}
                            />
                            Показывать прогноз
                        </Label>
                        {(forecast.pending || forecast.forecasts?.size === 0) && (
                            <output className="text-muted-foreground text-sm">
                                {forecast.pending
                                    ? 'Расчёт прогноза…'
                                    : 'Прогноз недоступен для выбранных рядов'}
                            </output>
                        )}
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-sm"
                                    className="size-(--field-height) motion-reduce:transition-none"
                                    aria-label={toggleLabel}
                                    aria-controls={parametersId}
                                    aria-expanded={parametersOpen}
                                    onClick={() => setParametersOpen((open) => !open)}
                                >
                                    <ChevronRight
                                        aria-hidden="true"
                                        className={cn(
                                            'motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-in-out',
                                            parametersOpen
                                                ? '-rotate-90 lg:-rotate-180'
                                                : 'rotate-90 lg:rotate-0',
                                        )}
                                    />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent className="motion-reduce:animate-none" sideOffset={4}>
                                {toggleLabel}
                            </TooltipContent>
                        </Tooltip>
                    </div>
                </TooltipProvider>
            )}
        </div>
    )
}
