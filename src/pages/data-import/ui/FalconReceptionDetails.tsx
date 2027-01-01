import {Checkbox} from '@/shared/ui/checkbox'
import {
    Table,
    TableBody,
    TableCaption,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/shared/ui/table'

import type {FalconPreview} from '../api/falcon-reception'
import {FalconMeasurementList} from './FalconMeasurementList'

const ownerStatus = {
    MATCHED: 'Агрегат найден',
    NOT_FOUND: 'Агрегат не найден',
    AMBIGUOUS: 'Найдено несколько агрегатов',
}

export function FalconReceptionDetails({
    report,
    selected,
    busy,
    onToggleOwner,
}: {
    report: FalconPreview
    selected: string[]
    busy: boolean
    onToggleOwner: (name: string, checked: boolean) => void
}) {
    const selectedOwners = new Set(selected)
    const {routeBinding} = report
    return (
        <div className="max-h-[55vh] min-w-0 space-y-4 overflow-auto text-sm">
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
                <dt className="font-medium">Всего измерений</dt>
                <dd className="font-medium">{report.measurementCount}</dd>
                <dt>Спектров</dt>
                <dd>{report.spectrumCount}</dd>
                <dt>Сигналов</dt>
                <dd>{report.signalCount}</dd>
                <dt>Скалярных значений</dt>
                <dd>{report.scalarCount}</dd>
                <dt>Контурных диаграмм</dt>
                <dd>{report.contourCount}</dd>
                <dt>Сопоставлено с агрегатами</dt>
                <dd>{report.boundMeasurementCount}</dd>
                <dt>Сопоставлено с функциями маршрута</dt>
                <dd>{routeBinding?.bindings.length ?? 0}</dd>
            </dl>
            {report.status === 'IMPORT_READY' && !routeBinding && (
                <p>Измерения будут привязаны только к агрегатам.</p>
            )}
            {report.owners.length > 0 && (
                <Table aria-label="Привязка к агрегатам">
                    <TableHeader className="bg-gray-5">
                        <TableRow>
                            <TableHead scope="col">Принять</TableHead>
                            <TableHead scope="col">Код в Falcon</TableHead>
                            <TableHead scope="col">Измерений</TableHead>
                            <TableHead scope="col">Код в ДИЭС</TableHead>
                            <TableHead scope="col">UID</TableHead>
                            <TableHead scope="col">Сопоставление</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {report.owners.map((owner) => (
                            <TableRow
                                key={owner.sourceAggregate}
                                className={
                                    selectedOwners.has(owner.sourceAggregate)
                                        ? 'bg-blue-20 hover:bg-blue-20'
                                        : 'hover:bg-accent-10'
                                }
                            >
                                <TableCell>
                                    <Checkbox
                                        aria-label={owner.sourceAggregate}
                                        checked={selectedOwners.has(owner.sourceAggregate)}
                                        disabled={busy}
                                        onCheckedChange={(checked) =>
                                            onToggleOwner(owner.sourceAggregate, checked === true)
                                        }
                                    />
                                </TableCell>
                                <TableCell className="wrap-break-word whitespace-normal">
                                    {owner.sourceAggregate}
                                </TableCell>
                                <TableCell className="tabular-nums">
                                    {owner.measurementCount}
                                </TableCell>
                                <TableCell className="wrap-break-word whitespace-normal">
                                    {owner.unitId ?? '—'}
                                </TableCell>
                                <TableCell>{owner.uid ?? '—'}</TableCell>
                                <TableCell className="whitespace-normal">
                                    {ownerStatus[owner.status]}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
            <FalconMeasurementList
                key={report.receptionId}
                report={report}
                selected={selected}
                busy={busy}
            />
            {!!routeBinding?.bindings.length && (
                <Table aria-label="Сопоставление с функциями маршрута">
                    <TableCaption className="mt-0 mb-2 caption-top text-left">
                        ID маршрута ДИЭС {routeBinding.measureRouteId}
                    </TableCaption>
                    <TableHeader className="bg-gray-5">
                        <TableRow>
                            <TableHead scope="col">ID функции маршрута</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {routeBinding.bindings.map(({sourceKey, routeFunctionId}) => (
                            <TableRow key={sourceKey}>
                                <TableCell className="tabular-nums">{routeFunctionId}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>
    )
}
