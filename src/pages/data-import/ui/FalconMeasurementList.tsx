import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import type {FalconPreview} from '../api/falcon-reception'
import {useFalconMeasurementPage} from '../hooks/useFalconMeasurementPage'
import {describeFalconMeasurement} from '../utils/falcon-measurement-display'

export function FalconMeasurementList({
    report,
    selected,
    busy,
}: {
    report: FalconPreview
    selected: string[]
    busy: boolean
}) {
    const [view, setView] = useState<'all' | 'selected'>('all')
    const selectedOwners = new Set(selected)
    const visibleOwners =
        view === 'selected'
            ? report.owners.filter(({sourceAggregate}) => selectedOwners.has(sourceAggregate))
            : undefined
    const selectedAggregates = visibleOwners?.map(({sourceAggregate}) => sourceAggregate)
    const measurementCount =
        visibleOwners?.reduce((total, owner) => total + owner.measurementCount, 0) ??
        report.measurementCount

    return (
        <section className="space-y-2" aria-label="Список измерений Falcon">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium">Измерения</h3>
                <SegmentedControl
                    aria-label="Показать записи"
                    value={view}
                    onValueChange={setView}
                    options={[
                        {value: 'all', label: 'Все', disabled: busy},
                        {value: 'selected', label: 'По агрегатам', disabled: busy},
                    ]}
                />
            </div>
            {measurementCount ? (
                <FalconMeasurementPage
                    key={JSON.stringify([view, selectedAggregates])}
                    report={report}
                    measurementCount={measurementCount}
                    selectedAggregates={selectedAggregates}
                    busy={busy}
                />
            ) : (
                <DataState title="Выберите агрегаты для просмотра" />
            )}
        </section>
    )
}

function FalconMeasurementPage({
    report,
    measurementCount,
    selectedAggregates,
    busy,
}: {
    report: FalconPreview
    measurementCount: number
    selectedAggregates: string[] | undefined
    busy: boolean
}) {
    const page = useFalconMeasurementPage({
        receptionId: report.receptionId,
        measurementCount,
        selectedAggregates,
    })

    return (
        <>
            {page.isFetching && <DataState tone="loading" title="Загрузка списка измерений…" />}
            {!!page.records.length && (
                <Table aria-label="Принятые измерения">
                    <TableHeader className="bg-gray-5">
                        <TableRow>
                            <TableHead scope="col">Имя</TableHead>
                            <TableHead scope="col">Агрегат и опора</TableHead>
                            <TableHead scope="col">Тип и режим</TableHead>
                            <TableHead scope="col">Дата измерения</TableHead>
                            <TableHead scope="col">Единицы измерения</TableHead>
                            <TableHead scope="col">Параметры</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {page.records.map((record) => {
                            const value = describeFalconMeasurement(record, report.sourceFormat)
                            return (
                                <TableRow key={record.sourceKey} className="hover:bg-accent-10">
                                    <TableCell className="wrap-break-word whitespace-normal">
                                        {value.name}
                                    </TableCell>
                                    <TableCell className="wrap-break-word whitespace-normal">
                                        <span className="font-medium">
                                            {record.sourceAggregate}
                                        </span>
                                        <div>
                                            {record.pointNo} · {value.direction}
                                        </div>
                                    </TableCell>
                                    <TableCell className="whitespace-normal">
                                        {value.type}
                                        <div className="text-ink-muted">{value.mode}</div>
                                    </TableCell>
                                    <TableCell className="tabular-nums">{value.time}</TableCell>
                                    <TableCell className="whitespace-normal">
                                        {value.units}
                                    </TableCell>
                                    <TableCell className="whitespace-normal tabular-nums">
                                        <dl>
                                            {record.functionTypeCode === 3 && (
                                                <>
                                                    <dt className="text-ink-muted">Значение</dt>
                                                    <dd>{value.scalar ?? '—'}</dd>
                                                </>
                                            )}
                                            {value.frequency !== null && (
                                                <>
                                                    <dt className="text-ink-muted">
                                                        Верхняя частота
                                                    </dt>
                                                    <dd>{value.frequency}</dd>
                                                </>
                                            )}
                                            <dt className="text-ink-muted">Число отсчётов</dt>
                                            <dd>{record.sampleSize}</dd>
                                        </dl>
                                    </TableCell>
                                </TableRow>
                            )
                        })}
                    </TableBody>
                </Table>
            )}
            {page.multiplePages && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                        size="sm"
                        variant="outline"
                        aria-label="Предыдущие измерения"
                        disabled={busy || page.isFetching || !page.hasPrevious}
                        onClick={page.previous}
                    >
                        Назад
                    </Button>
                    <span className="tabular-nums">
                        {page.first}–{page.last} из {measurementCount}
                    </span>
                    <Button
                        size="sm"
                        variant="outline"
                        aria-label="Следующие измерения"
                        disabled={busy || page.isFetching || !page.hasNext}
                        onClick={page.next}
                    >
                        Вперёд
                    </Button>
                </div>
            )}
        </>
    )
}
