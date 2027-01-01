import {isPartialDiagnosisHistory} from '@/entities/diagnosis'
import {useSessionStore} from '@/entities/session'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'

import {useTrendForecast} from '../hooks/useTrendForecast'
import {useTrendLimits} from '../hooks/useTrendLimits'
import {useTrendsData} from '../hooks/useTrendsData'
import {useTrendSelection} from '../hooks/useTrendSelection'
import {useTrendsForm} from '../hooks/useTrendsForm'
import {useTrendsWorkspaceControls} from '../hooks/useTrendsWorkspaceControls'
import {TrendChart} from './TrendChart'
import {TrendParameters} from './TrendParameters'
import {TrendsToolbar} from './TrendsToolbar'

/** Открывает фильтры пользователя заново при смене пользователя или агрегата. */
export function TrendsPanel({uid}: {uid: number}) {
    const userId = useSessionStore((state) => state.user?.id)
    return <TrendsWorkspace key={`${userId}:${uid}`} uid={uid} userId={userId} />
}

function TrendsWorkspace({uid, userId}: {uid: number; userId: number | undefined}) {
    const form = useTrendsForm(userId)
    const {start, end, group, showSmoothed, selectedSupports, selected} = form
    const data = useTrendsData(uid, start, end, group)
    const {from, till, valid, query} = data
    const workspace = useTrendsWorkspaceControls(valid, query.data)
    const {rootRef, parametersOpen, parametersId} = workspace
    const selection = useTrendSelection(data, form)
    const forecast = useTrendForecast(
        uid,
        selection.chartSeries,
        form.showForecast,
        form.forecastDays,
    )
    const series = useTrendLimits(uid, group === 'Дефекты', data.history, selection.chartSeries)

    return (
        <div
            ref={rootRef}
            data-trends-workspace=""
            className="flex h-full min-h-0 flex-col gap-3 p-4 select-none [&_input]:select-text [&_textarea]:select-text"
        >
            <TrendsToolbar
                forecast={forecast}
                form={form}
                workspace={workspace}
                hasData={valid && !!query.data?.length}
                resetSelection={selection.resetSelection}
            />
            <div className="min-h-0 flex-1">
                {!from || !till ? (
                    <DataState title="Выберите период" />
                ) : !valid ? (
                    <DataState title="Дата начала должна быть не позже даты окончания" />
                ) : query.isPending ? (
                    <DataState tone="loading" title="Загрузка истории диагнозов" />
                ) : query.isError ? (
                    <DataState
                        tone="error"
                        title="Не удалось загрузить историю диагнозов"
                        action={
                            <Button variant="outline" onClick={() => void query.refetch()}>
                                Повторить
                            </Button>
                        }
                    />
                ) : !query.data?.length ? (
                    <DataState title="За выбранный период диагнозы не найдены" />
                ) : (
                    <div
                        className={cn(
                            'grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:motion-safe:transition-[grid-template-columns] lg:motion-safe:duration-200 lg:motion-safe:ease-in-out',
                            parametersOpen
                                ? 'lg:grid-cols-[272px_minmax(0,1fr)]'
                                : 'lg:grid-cols-[0px_minmax(0,1fr)]',
                        )}
                    >
                        <TrendParameters
                            parametersId={parametersId}
                            parametersOpen={parametersOpen}
                            group={group}
                            selected={selected}
                            selectedSupports={selectedSupports}
                            selection={selection}
                        />
                        <div className="flex min-h-0 min-w-0 flex-col gap-3">
                            {isPartialDiagnosisHistory(query.data) && (
                                <DataState title="Загружено 500 диагнозов" tone="partial">
                                    Получен предельный объём истории. Данные могут быть неполными.
                                </DataState>
                            )}
                            <TrendChart
                                key={JSON.stringify([uid, from, till, group])}
                                series={series}
                                userId={userId}
                                forecasts={forecast.forecasts}
                                showSmoothed={showSmoothed}
                            />
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
