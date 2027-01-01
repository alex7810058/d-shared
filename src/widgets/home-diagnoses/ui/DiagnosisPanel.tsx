import {useState} from 'react'

import {DiagnosisDateButton} from '@/entities/diagnosis'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'

import {useDiagnosis} from '../hooks/useDiagnosis'
import {ParameterActivityContext, useParameterActivity} from '../hooks/useParameterActivity'
import {useSchemeSpectra, type SchemeSpectra} from '../hooks/useSchemeSpectra'
import {TemporaryParameterValues} from '../hooks/useTemporaryParameterValues'
import type {DiagnosisRun} from '../model/diagnosis'
import {DiagnosisResultUnavailableError} from '../model/diagnosis'
import {DiagnosisBlocks} from './DiagnosisBlocks'
import {DiagnosisFilters} from './DiagnosisFilters'
import {DiagnosisHistory} from './DiagnosisHistory'
import {DiagnosisInfoDialog} from './DiagnosisInfoDialog'
import {DiagnosisScheme} from './DiagnosisScheme'
import {DiagnosisSchemeHeader} from './DiagnosisSchemeHeader'
import {FulcrumVibrationPanel} from './FulcrumVibrationPanel'

export function DiagnosisPanel({
    uid,
    revision = 0,
    schemeBottom = false,
    calculating,
    onSchemeBottomChange,
    run,
    initialRun,
    spectra,
}: {
    uid: number
    revision?: number
    schemeBottom?: boolean
    calculating?: boolean
    onSchemeBottomChange?: (bottom: boolean) => void
    run?: DiagnosisRun
    initialRun?: DiagnosisRun
    spectra?: SchemeSpectra
}) {
    const model = useDiagnosis(uid, run, initialRun, revision)
    const isForecast = model.selected?.isForecast === true
    const activity = useParameterActivity(uid, !run && !isForecast && !!model.data)
    const [infoOpen, setInfoOpen] = useState(false)
    const query = model.query
    const empty =
        query.isSuccess && !model.data && model.history.isSuccess && !model.history.data.length
    const showVibration =
        !run && (!empty || model.measurements.isError || !!model.measurements.data?.length)
    const date = model.data?.date ?? model.selected?.date
    const onSpectra = useSchemeSpectra(
        uid,
        date,
        model.schemeReady ? spectra : undefined,
        model.data?.objectId,
    )
    const runId = model.selected?.id ?? model.data?.runId ?? model.query.data?.runId
    const panel = (
        <div className="flex flex-col">
            {!run && (
                <section
                    aria-label="Схема агрегата"
                    data-slot="diagnosis-scheme"
                    className={`space-y-2 border-t border-gray-200 bg-white ${schemeBottom ? 'order-last' : ''}`}
                >
                    <DiagnosisSchemeHeader
                        schemeBottom={schemeBottom}
                        onChange={onSchemeBottomChange}
                    />
                    <DiagnosisScheme
                        key={uid}
                        diagnosisKey={JSON.stringify([uid, runId, date, revision])}
                        calculating={calculating}
                        archivedFulcrums={model.schemeData?.fulcrums}
                        spinFrequencies={model.schemeData?.spinFrequencies}
                        uid={uid}
                        blocks={model.schemeData?.blocks ?? []}
                        vibrations={model.schemeData?.vibrations}
                        parameters={model.schemeData?.parameters}
                        parameterCoverage={model.schemeData?.parameterCoverage}
                        onSpectra={onSpectra}
                    />
                </section>
            )}
            <DiagnosisInfoDialog
                open={infoOpen && model.information.length > 0}
                onOpenChange={setInfoOpen}
                groups={model.information}
            />
            {!run && <DiagnosisHistory model={model} />}
            <div className={run ? '' : '@container bg-[#f9fafb] px-8 pt-6 pb-8'}>
                <div
                    className={
                        run
                            ? ''
                            : cn(
                                  'grid grid-cols-1 items-start gap-6 rounded-xl bg-white px-7.25 py-[16px] shadow-[0_1px_2px_rgb(0_0_0/0.1)]',
                                  showVibration && '@min-[1202px]:grid-cols-[minmax(0,1fr)_600px]',
                              )
                    }
                >
                    <div className="flex min-w-0 flex-col gap-[16px]">
                        <div className="min-w-0 leading-[1.35] [&_button]:max-w-full [&_button]:text-left [&_button]:whitespace-normal">
                            <h3 className="text-2xl">
                                {isForecast ? 'Прогноз на ' : 'Просмотреть диагноз за '}
                                {run ? (
                                    <span className="text-primary">
                                        {new Intl.DateTimeFormat('ru-RU', {
                                            dateStyle: 'short',
                                            timeStyle: 'medium',
                                        })
                                            .format(new Date(run.date))
                                            .replace(',', '')}{' '}
                                    </span>
                                ) : (
                                    <DiagnosisDateButton
                                        date={date}
                                        onClick={() => model.setOpen(true)}
                                    />
                                )}
                            </h3>
                        </div>
                        {model.data?.comment && (
                            <p className="text-ink text-sm wrap-anywhere whitespace-pre-wrap">
                                {model.data.comment}
                            </p>
                        )}
                        {query.isPending ? (
                            <DataState tone="loading" title="Загрузка диагноза" />
                        ) : query.error instanceof DiagnosisResultUnavailableError ? (
                            <DataState title="Данные диагноза не сохранены" />
                        ) : query.isError ? (
                            <DataState
                                tone="error"
                                title="Не удалось загрузить диагноз"
                                action={
                                    <Button variant="outline" onClick={() => void query.refetch()}>
                                        Повторить
                                    </Button>
                                }
                            />
                        ) : !model.data ? (
                            <DataState
                                title={empty ? 'Диагнозы не найдены' : 'Диагноз не найден'}
                            />
                        ) : (
                            <>
                                {model.detailsError && (
                                    <DataState
                                        tone="partial"
                                        title="Не удалось загрузить подробности расчёта"
                                        action={
                                            <Button
                                                variant="outline"
                                                onClick={() => void model.retryDetails()}
                                            >
                                                Повторить
                                            </Button>
                                        }
                                    />
                                )}
                                <DiagnosisFilters
                                    model={model}
                                    onInformation={() => setInfoOpen(true)}
                                />

                                {model.blocks.length ? (
                                    <DiagnosisBlocks
                                        blocks={model.blocks}
                                        blankMissingValues={isForecast}
                                        detailsPending={model.detailsPending}
                                        detailsError={model.detailsError}
                                    />
                                ) : (
                                    <DataState
                                        title={
                                            model.data.blocks.length
                                                ? 'По выбранным условиям дефекты не найдены'
                                                : 'В диагнозе нет дефектов'
                                        }
                                    />
                                )}
                            </>
                        )}
                    </div>
                    {showVibration && (
                        <div className="w-full max-w-150 min-w-0">
                            <FulcrumVibrationPanel uid={uid} measurements={model.measurements} />
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
    return (
        <ParameterActivityContext.Provider value={model.schemeReady ? activity : null}>
            <TemporaryParameterValues
                uid={uid}
                runId={runId}
                calculationRevision={revision}
                date={run || isForecast ? undefined : model.data?.date}
            >
                {panel}
            </TemporaryParameterValues>
        </ParameterActivityContext.Provider>
    )
}
