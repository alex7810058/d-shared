import {queryKeys} from '@/shared/api'
import {DataState} from '@/shared/ui/data-state'
import {DateRangePicker} from '@/shared/ui/date-range-picker'
import {TableCell, TableRow} from '@/shared/ui/table'

import {inspectionPdf} from '../api/inspection'
import {useInspectionOrder} from '../hooks/useInspectionOrder'
import {Action, Grid} from './OrderControls'
import {OrderDocument} from './OrderPdf'

function dateText(value: string) {
    return value.split('-').reverse().join('.')
}

/** Показывает плановые осмотры в пределах двух выбранных календарных дат. */
export function Inspection({placementId}: {placementId: number}) {
    const {range, setRange, period, valid, query} = useInspectionOrder(placementId)
    const {from, to} = period
    const data = query.data
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-4">
                <DateRangePicker value={range} onChange={setRange} futureYears={100} required />
                {valid && data && data.items.length > 0 && (
                    <OrderDocument
                        key={data.revision}
                        title="Наряд на обследование"
                        description={dateText(from) + ' — ' + dateText(to)}
                        disabled={query.isFetching || query.isError}
                        mutationKey={queryKeys.orders.inspectionPdf(data.revision)}
                        generate={(signal) => inspectionPdf(period, data.revision, signal)}
                        changed={() => void query.refetch()}
                    />
                )}
            </div>
            {!valid ? (
                <DataState
                    title={!from || !to ? 'Укажите обе даты' : 'Дата начала позже даты окончания'}
                />
            ) : query.isPending ? (
                <DataState tone="loading" title="Проверка сроков осмотра" />
            ) : query.isError || !data ? (
                <DataState
                    tone="error"
                    title="Не удалось загрузить сроки осмотра"
                    action={
                        <Action tip="Повторить" onClick={() => void query.refetch()}>
                            Повторить
                        </Action>
                    }
                />
            ) : (
                <>
                    <h2 className="text-xl font-medium">
                        Агрегаты к обследованию ({data.items.length})
                    </h2>
                    {data.missing > 0 && (
                        <p className="text-muted-foreground text-sm">
                            Без плановой даты — {data.missing}
                        </p>
                    )}
                    {data.items.length === 0 ? (
                        <DataState
                            title={
                                data.missing
                                    ? 'Нет подтверждённых сроков осмотра за выбранный период'
                                    : 'На этот период осмотры не запланированы'
                            }
                        />
                    ) : (
                        <div className="overflow-hidden rounded-lg border">
                            <Grid
                                scrollLabel="Агрегаты к обследованию"
                                head={[
                                    'Цех',
                                    'Агрегат',
                                    'Последний осмотр',
                                    'Плановый осмотр',
                                    'Обратить внимание',
                                ]}
                            >
                                {data.items.map((item) => (
                                    <TableRow key={item.uid}>
                                        <TableCell className="whitespace-normal">
                                            {item.house}
                                        </TableCell>
                                        <TableCell className="whitespace-normal">
                                            {item.name}
                                        </TableCell>
                                        <TableCell>
                                            {item.last ? dateText(item.last) : '—'}
                                        </TableCell>
                                        <TableCell>{dateText(item.due)}</TableCell>
                                        <TableCell className="whitespace-normal">
                                            {item.point && (
                                                <div>Повышенная вибрация на опоре {item.point}</div>
                                            )}
                                            {item.targets.length > 0 && (
                                                <div>
                                                    Дефекты на узлах — {item.targets.join(', ')}
                                                </div>
                                            )}
                                            {!item.point && !item.targets.length && '—'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </Grid>
                        </div>
                    )}
                </>
            )}
        </div>
    )
}
