import {useIsMutating} from '@tanstack/react-query'
import {ChevronDown} from 'lucide-react'
import {useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import {queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {PageHeader} from '@/shared/ui/page-header'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {SectionTabsList, SectionTabsTrigger, Tabs, TabsContent} from '@/shared/ui/tabs'
import {DiagnosisBlocks} from '@/widgets/home-diagnoses'

import {useForecastForDate} from '../hooks/useForecastForDate'
import {FailureForecast} from './FailureForecast'
import {ForecastArchive} from './ForecastArchive'
import {ForecastDateCalendar} from './ForecastDateCalendar'
import {ForecastProgress} from './ForecastProgress'
import {ParameterForecast} from './ParameterForecast'
import {RepairDateDialog} from './RepairDateDialog'

type ForecastMode = 'on-date' | 'by-parameter' | 'failure-date'

export function ForecastsPage() {
    const {selected} = useEquipmentSelection()
    const uid = selected?.kind === 'unit' ? Number(selected.sourceId) : 0
    const name = Number.isSafeInteger(uid) && uid > 0 ? selected?.name : undefined
    return <ForecastWorkspace key={uid} uid={uid} aggregateName={name} />
}

function ForecastWorkspace({uid, aggregateName}: {uid: number; aggregateName?: string}) {
    const {
        date,
        firstAvailableDate,
        setDate,
        pending,
        progress,
        run,
        forecast,
        dateForecast,
        resetForecast,
        updating,
        setActive,
        diagnosticRouteId,
    } = useForecastForDate(uid, aggregateName)
    const [mode, setMode] = useState<ForecastMode>('on-date')
    const [parameterReady, setParameterReady] = useState(false)
    const [revision, restart] = useState(0)
    const valuePending = useIsMutating({mutationKey: queryKeys.forecasts.prognoseForValue(uid)}) > 0
    const failurePending =
        useIsMutating({mutationKey: queryKeys.forecasts.prognoseFailureDate(uid)}) > 0
    const busy = pending || valuePending || failurePending
    const ready =
        mode === 'on-date' || (!!diagnosticRouteId && (mode === 'failure-date' || parameterReady))
    function onSaved() {
        resetForecast()
        restart((old) => old + 1)
    }
    const aggregate = aggregateName !== undefined
    return (
        <Tabs value="forecast" className="font-ui bg-workspace-bg min-h-full min-w-0 gap-0">
            <PageHeader
                title="Прогнозы"
                titleClassName={aggregate ? 'sr-only' : 'type-heading'}
                className="border-gray-10 border-b bg-white px-[clamp(16px,3.34vw,64px)] pt-8 pb-2"
                rowClassName="items-center gap-x-6 gap-y-3"
                subtitle={
                    aggregate && <h2 className="type-heading wrap-anywhere">{aggregateName}</h2>
                }
                actions={
                    aggregate && (
                        <ForecastActions
                            uid={uid}
                            mode={mode}
                            ready={ready}
                            pending={busy}
                            updating={updating}
                            onRun={run}
                            onSaved={onSaved}
                        />
                    )
                }
            >
                {aggregate && (
                    <SectionTabsList aria-label="Разделы прогнозов" className="mt-4">
                        <SectionTabsTrigger value="forecast">Прогноз</SectionTabsTrigger>
                        <SectionTabsTrigger
                            value="archive"
                            disabled
                            className="disabled:opacity-100"
                        >
                            Архив
                        </SectionTabsTrigger>
                    </SectionTabsList>
                )}
            </PageHeader>
            <TabsContent value="forecast" className="flex px-[clamp(12px,1.67vw,32px)] pt-6">
                {aggregate ? (
                    <div className="@container min-w-0 flex-1 rounded-t-lg bg-white px-[clamp(12px,1.67vw,32px)] pt-4 pb-8">
                        <SegmentedControl
                            aria-label="Вид прогноза"
                            value={mode}
                            onValueChange={setMode}
                            options={[
                                {
                                    value: 'on-date',
                                    label: 'Прогноз ДС на дату',
                                    disabled: busy && mode !== 'on-date',
                                },
                                {
                                    value: 'by-parameter',
                                    disabled: busy && mode !== 'by-parameter',
                                    label: 'Прогноз даты по значению параметра',
                                },
                                {
                                    value: 'failure-date',
                                    label: 'Прогноз даты отказа',
                                    disabled: busy && mode !== 'failure-date',
                                },
                            ]}
                            className="gap-6"
                            listClassName="flex-wrap justify-start group-data-[orientation=horizontal]/tabs:h-auto"
                        >
                            <TabsContent value="on-date">
                                {progress && <ForecastProgress progress={progress} />}
                                <div className="grid items-start gap-6 @min-[42rem]:grid-cols-[clamp(15rem,24.3%,339px)_minmax(0,1fr)]">
                                    <ForecastDateCalendar
                                        date={date}
                                        firstAvailableDate={firstAvailableDate}
                                        onSelect={setDate}
                                    />
                                    <ForecastArchive
                                        uid={uid}
                                        diagnosticRouteId={diagnosticRouteId}
                                        setActive={setActive}
                                        pending={busy || updating}
                                    />
                                </div>
                                {dateForecast && (
                                    <div className="mt-4 space-y-3">
                                        <DataState
                                            tone={
                                                dateForecast.coverage?.isFullyDefined
                                                    ? 'ready'
                                                    : 'partial'
                                            }
                                            title={`Прогноз на ${date.toLocaleDateString('ru-RU')}`}
                                        >
                                            <p>
                                                Активных диагнозов — {dateForecast.diagnosisCount}.
                                                Рассчитано параметров —{' '}
                                                {dateForecast.forecastParameterCount}.
                                            </p>
                                            {dateForecast.coverage && (
                                                <p>
                                                    Состояний с полными данными —{' '}
                                                    {dateForecast.coverage.stateFullyDefinedCount},
                                                    с частичными —{' '}
                                                    {
                                                        dateForecast.coverage
                                                            .statePartiallyDefinedCount
                                                    }
                                                    , без данных —{' '}
                                                    {dateForecast.coverage
                                                        .stateNoDefinedLocatorsCount +
                                                        dateForecast.coverage
                                                            .stateWithoutLocatorsCount}
                                                    .
                                                </p>
                                            )}
                                            {dateForecast.archiveNote && (
                                                <p>{dateForecast.archiveNote}</p>
                                            )}
                                        </DataState>
                                        <DiagnosisBlocks
                                            blocks={dateForecast.blocks}
                                            blankMissingValues
                                        />
                                    </div>
                                )}
                                {forecast && (
                                    <DataState
                                        className="mt-4"
                                        tone="ready"
                                        title={`Прогноз на ${date.toLocaleDateString('ru-RU')}`}
                                    >
                                        <p>Состояние по маршруту — {forecast.state}</p>
                                        {forecast.historyCount && (
                                            <p>Дней в расчёте — {forecast.historyCount}</p>
                                        )}
                                        {forecast.defectGroups.map((group) => (
                                            <p key={group.name}>
                                                {group.name} — {group.state}
                                            </p>
                                        ))}
                                    </DataState>
                                )}
                            </TabsContent>
                            <TabsContent value="by-parameter">
                                {diagnosticRouteId ? (
                                    <ParameterForecast
                                        onReady={setParameterReady}
                                        key={diagnosticRouteId + '-' + revision}
                                        uid={uid}
                                        routeId={diagnosticRouteId}
                                    />
                                ) : (
                                    <DataState title="Расчётный маршрут недоступен" />
                                )}
                            </TabsContent>
                            <TabsContent value="failure-date">
                                {diagnosticRouteId ? (
                                    <FailureForecast
                                        setActive={setActive}
                                        updating={updating}
                                        key={diagnosticRouteId + '-' + revision}
                                        uid={uid}
                                        routeId={diagnosticRouteId}
                                    />
                                ) : (
                                    <DataState title="Расчётный маршрут недоступен" />
                                )}
                            </TabsContent>
                        </SegmentedControl>
                    </div>
                ) : (
                    <DataState title="Выберите агрегат в дереве оборудования" />
                )}
            </TabsContent>
        </Tabs>
    )
}

function ForecastActions({
    uid,
    mode,
    ready,
    onSaved,
    pending,
    updating,
    onRun,
}: {
    uid: number
    mode: ForecastMode
    ready: boolean
    onSaved: () => void
    pending: boolean
    updating: boolean
    onRun: () => void
}) {
    return (
        <div className="flex flex-wrap items-center gap-2">
            <RepairDateDialog uid={uid} disabled={pending || updating} onSaved={onSaved} />
            <div className="bg-blue-80 flex h-8 items-center rounded">
                <Button
                    type={mode === 'on-date' ? 'button' : 'submit'}
                    form={mode === 'on-date' ? undefined : mode}
                    size="sm"
                    disabled={pending || updating || !ready}
                    onClick={mode === 'on-date' ? onRun : undefined}
                    className="rounded-none bg-transparent px-2 font-normal"
                >
                    {pending ? 'Расчёт прогноза…' : 'Сделать прогноз'}
                </Button>
                <Button
                    type="button"
                    size="icon-xs"
                    disabled
                    aria-label="Варианты прогноза"
                    className="rounded-none border-l border-white/60 bg-transparent disabled:opacity-100"
                >
                    <ChevronDown />
                </Button>
            </div>
        </div>
    )
}
