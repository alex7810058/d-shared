import {DataState} from '@/shared/ui/data-state'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {useReception} from '../hooks/useReception'

const titles = {
    empty: 'В приборе нет измеренных данных',
    error: 'Приём не подтверждён',
    partial: 'Сохранение полного комплекта не подтверждено',
} as const

export function ReceptionResult({reception}: {reception: ReturnType<typeof useReception>}) {
    const {state, report} = reception
    if (state === 'idle' || state === 'loading') return null
    const title =
        state === 'ready'
            ? report?.writePerformed
                ? 'Измерения получены и сохранены'
                : 'Измерения уже есть в базе'
            : titles[state]
    return (
        <section className="mt-4" aria-label="Результат приёма">
            <DataState title={title} tone={state}>
                {state === 'empty' &&
                    'Проверьте, выполнены ли измерения по выбранному маршруту и выбран ли нужный прибор.'}
                {state === 'error' &&
                    (reception.error ?? 'Не удалось подтвердить получение измерений.')}
                {report?.measuredPointCount !== null &&
                    report?.measuredPointCount !== undefined && (
                        <p className="mt-2 font-medium">
                            Получено точек: {report.measuredPointCount}
                        </p>
                    )}
                {!!report?.blockReasons.length && (
                    <ul className="mt-2 list-inside list-disc space-y-1">
                        {[...new Set(report.blockReasons)].map((reason) => (
                            <li key={reason}>{reason}</li>
                        ))}
                    </ul>
                )}
            </DataState>
            {!!report?.points.length && (
                <div className="mt-4">
                    <h3 className="mb-2 text-sm font-medium">Отчёт обмена</h3>
                    <ScrollArea className="rounded border" orientation="horizontal">
                        <table aria-label="Принятые точки" className="w-full text-left text-sm">
                            <thead className="bg-gray-5">
                                <tr>
                                    <th className="p-3 font-medium" scope="col">
                                        Точка прибора
                                    </th>
                                    <th className="p-3 font-medium" scope="col">
                                        Функция маршрута
                                    </th>
                                    <th className="p-3 font-medium" scope="col">
                                        Состояние
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {report.points.map((point, index) => (
                                    <tr key={index} className="border-gray-10 border-t">
                                        <td className="p-3">{point.number}</td>
                                        <td className="p-3">{point.routeItemId ?? '—'}</td>
                                        <td className="p-3">{point.state}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </ScrollArea>
                </div>
            )}
        </section>
    )
}
