import {ArrowRight} from 'lucide-react'
import {Fragment} from 'react'

import {queryKeys} from '@/shared/api'
import {DataState} from '@/shared/ui/data-state'
import {TableCell, TableRow} from '@/shared/ui/table'

import {repairListPdf, type RepairTarget} from '../api/repair-list'
import {useRepairList} from '../hooks/useRepairList'
import {diagnosisDate} from '../utils/repair-list-export'
import {Action, Grid} from './OrderControls'
import {OrderDocument} from './OrderPdf'
import {RepairListExport} from './RepairListExport'

/** Сводный список с переходом к наряду отдельного агрегата. */
export function RepairList({
    placementId,
    name,
    onOpen,
}: {
    placementId: number
    name: string
    onOpen?: (target: RepairTarget) => void
}) {
    const {query, unitIds, open} = useRepairList(placementId, onOpen)
    if (query.isPending) return <DataState tone="loading" title="Проверка последних диагнозов" />
    if (query.isError)
        return (
            <DataState
                tone="error"
                title="Не удалось получить список агрегатов"
                action={
                    <Action tip="Повторить" onClick={() => void query.refetch()}>
                        Повторить
                    </Action>
                }
            />
        )
    const {items, incomplete, revision} = query.data
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-xl font-medium">
                    {name} · {incomplete ? 'В списке ремонта' : 'Требуется ремонт'} ({items.length})
                </h3>
                {items.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                        <RepairListExport list={query.data} disabled={query.isFetching} />
                        <OrderDocument
                            key={revision}
                            title="Список агрегатов, требующих ремонта"
                            description={name}
                            disabled={query.isFetching}
                            mutationKey={queryKeys.orders.repairListPdf(revision)}
                            generate={(signal) => repairListPdf(placementId, revision, signal)}
                            changed={() => void query.refetch()}
                        />
                    </div>
                )}
            </div>
            {incomplete && (
                <DataState tone="partial" title="Недостаточно данных для оценки всех агрегатов">
                    Для некоторых агрегатов нет сохранённого диагноза или доступны не все данные о
                    вибрации и дефектах.
                </DataState>
            )}
            {items.length ? (
                <Grid
                    scrollLabel="Агрегаты, требующие ремонта"
                    head={['Агрегат', 'Дата диагноза', 'Основание', '']}
                >
                    {items.map((item, index) => {
                        const id = unitIds.get(item.uid)
                        return (
                            <Fragment key={item.uid}>
                                {items[index - 1]?.houseId !== item.houseId && (
                                    <TableRow className="bg-gray-5 hover:bg-gray-5">
                                        <TableCell colSpan={4} className="font-semibold">
                                            {item.house}
                                        </TableCell>
                                    </TableRow>
                                )}
                                <TableRow
                                    className={id ? 'hover:bg-accent-10 cursor-pointer' : undefined}
                                    onClick={() => id && open(id, item)}
                                >
                                    <TableCell className="whitespace-normal">{item.name}</TableCell>
                                    <TableCell>{diagnosisDate(item.date)}</TableCell>
                                    <TableCell>{item.reason}</TableCell>
                                    <TableCell>
                                        {id ? (
                                            <Action
                                                tip={'Открыть наряд ' + item.name}
                                                className="text-primary hover:bg-transparent"
                                            >
                                                Открыть <ArrowRight />
                                            </Action>
                                        ) : (
                                            'Нет в дереве'
                                        )}
                                    </TableCell>
                                </TableRow>
                            </Fragment>
                        )
                    })}
                </Grid>
            ) : !incomplete ? (
                <DataState title="По последним диагнозам нет агрегатов для включения в список ремонта" />
            ) : null}
        </div>
    )
}
