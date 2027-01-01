import {DataState} from '@/shared/ui/data-state'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import {useFailureForecast} from '../hooks/useFailureForecast'
import type {useForecastForDate} from '../hooks/useForecastForDate'
import {ForecastArchive} from './ForecastArchive'

export function FailureForecast({
    uid,
    routeId,
    setActive,
    updating,
}: {
    uid: number
    routeId: number
} & Pick<ReturnType<typeof useForecastForDate>, 'setActive' | 'updating'>) {
    const {data, pending, submit, changeActivity} = useFailureForecast(uid, routeId, {
        setActive,
        updating,
    })
    return (
        <form id="failure-date" className="space-y-4 pt-4" onSubmit={submit}>
            <ForecastArchive
                uid={uid}
                diagnosticRouteId={routeId}
                pending={pending}
                setActive={changeActivity}
            />
            {data && (
                <DataState
                    tone={data.candidates.length ? 'ready' : 'partial'}
                    title={
                        data.status === 'AlreadyFailed' ? 'Отказ уже зафиксирован' : data.comment
                    }
                >
                    {data.candidates.length > 0 && (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Дефект или параметр</TableHead>
                                    <TableHead>Дата отказа</TableHead>
                                    <TableHead>Порог</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data.candidates.map((item) => (
                                    <TableRow key={`${item.date}:${item.sourceKind}:${item.name}`}>
                                        <TableCell>{item.name}</TableCell>
                                        <TableCell>
                                            {new Date(item.date).toLocaleString('ru-RU')}
                                        </TableCell>
                                        <TableCell>
                                            {item.limit.toLocaleString('ru-RU', {
                                                maximumSignificantDigits: 9,
                                            })}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </DataState>
            )}
        </form>
    )
}
