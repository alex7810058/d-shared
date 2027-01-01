import {Activity} from 'lucide-react'

import {
    DiagnosisDateButton,
    DiagnosisDateDialog,
    DiagnosisDateList,
    isPartialDiagnosisHistory,
    type DiagnosisRun,
} from '@/entities/diagnosis'
import {DataState} from '@/shared/ui/data-state'
import {Progress} from '@/shared/ui/progress'
import {TableCell, TableRow} from '@/shared/ui/table'

import type {RepairTarget} from '../api/repair-list'
import {useOrderDefects} from '../hooks/useOrderDefects'
import {useOrderDiagnosis} from '../hooks/useOrderDiagnosis'
import {Jobs} from './Jobs'
import {Action, Grid} from './OrderControls'

export function UnitOrder({uid, target}: {uid: number; target?: RepairTarget}) {
    const {history, loading, missingChoice, runs, run, draft, setDraft, confirm, onEditingChange} =
        useOrderDiagnosis(uid, target)
    return (
        <>
            {run && (
                <h2 className="flex flex-wrap items-baseline gap-x-2 text-2xl font-normal">
                    Наряд на ремонт за
                    <DiagnosisDateButton date={run.date} onClick={() => setDraft(run.id)} />
                </h2>
            )}
            {draft !== undefined && (
                <DiagnosisDateDialog
                    open
                    onOpenChange={(open) => {
                        if (!open) setDraft(undefined)
                    }}
                    disabled={!runs.some((r) => r.id === draft)}
                    onConfirm={confirm}
                >
                    <DiagnosisDateList
                        runs={runs}
                        selectedId={draft}
                        onSelect={(r) => setDraft(r.id)}
                    />
                </DiagnosisDateDialog>
            )}
            {isPartialDiagnosisHistory(history.data) && (
                <DataState tone="partial" title="Показана только часть архива" />
            )}
            {loading && <DataState tone="loading" title="Загрузка истории диагнозов" />}
            {history.isError && (
                <DataState
                    tone={run ? 'partial' : 'error'}
                    title="Не удалось получить историю диагнозов"
                    action={
                        <Action tip="Повторить" onClick={() => void history.refetch()}>
                            Повторить
                        </Action>
                    }
                />
            )}
            {run && <Order key={run.id} uid={uid} run={run} onEditingChange={onEditingChange} />}
            {!run && !loading && history.isSuccess && (
                <DataState
                    title={
                        missingChoice
                            ? 'Выбранный диагноз недоступен. Откройте список ремонта заново.'
                            : 'Для наряда нужен включённый диагноз агрегата'
                    }
                />
            )}
        </>
    )
}

function Order({
    uid,
    run,
    onEditingChange,
}: {
    uid: number
    run: DiagnosisRun
    onEditingChange: (editing: boolean) => void
}) {
    const {query, defects} = useOrderDefects(uid, run)
    return (
        <>
            <section className="overflow-hidden rounded-lg border">
                <h3 className="flex items-center gap-2 px-5 py-4 text-lg font-medium">
                    <Activity className="text-primary size-5" />
                    Обнаруженные дефекты
                </h3>
                {query.isPending ? (
                    <DataState tone="loading" title="Загрузка диагноза" />
                ) : query.isError || !query.data ? (
                    <DataState
                        tone="error"
                        title="Не удалось получить диагноз"
                        action={
                            <Action tip="Повторить" onClick={() => void query.refetch()}>
                                Повторить
                            </Action>
                        }
                    />
                ) : (
                    <>
                        {defects.length ? (
                            <Grid
                                scrollLabel="Обнаруженные дефекты"
                                head={['Блок', 'Дефект', 'Вероятность', 'Сила']}
                            >
                                {defects.map(({node, d}, i) => (
                                    <TableRow key={i}>
                                        <TableCell className="whitespace-normal">{node}</TableCell>
                                        <TableCell className="whitespace-normal">
                                            {d.name}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-3 tabular-nums">
                                                {d.probability !== null &&
                                                    d.probability >= 0 &&
                                                    d.probability <= 100 && (
                                                        <Progress
                                                            aria-label={'Вероятность — ' + d.name}
                                                            value={d.probability}
                                                            className="hidden h-1.5 w-16 xl:block"
                                                        />
                                                    )}
                                                {d.probability === null
                                                    ? '—'
                                                    : d.probability.toLocaleString('ru-RU', {
                                                          maximumFractionDigits: 2,
                                                      }) + ' %'}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <span
                                                className={
                                                    'inline-flex items-center gap-2 rounded-sm px-2 py-1 ' +
                                                    (d.strengthLevel === 3
                                                        ? 'bg-strength-critical/10'
                                                        : d.strengthLevel === 2
                                                          ? 'bg-yellow-30/30'
                                                          : 'bg-gray-5')
                                                }
                                            >
                                                {
                                                    ['', 'Слабый', 'Средний', 'Сильный'][
                                                        d.strengthLevel ?? 0
                                                    ]
                                                }{' '}
                                                {d.strength !== null &&
                                                    '· ' +
                                                        d.strength.toLocaleString('ru-RU', {
                                                            maximumFractionDigits: 2,
                                                        })}
                                            </span>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </Grid>
                        ) : (
                            <DataState title="В диагнозе нет выявленных дефектов" />
                        )}
                    </>
                )}
            </section>
            <Jobs uid={uid} runId={run.id} onEditingChange={onEditingChange} />
        </>
    )
}
