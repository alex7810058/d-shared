import {ArrowDownToLine, ArrowUpFromLine, List} from 'lucide-react'
import {useId, useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import type {FalconCollectModel} from '../hooks/useFalconCollect'
import {useFalconRouteDelete} from '../hooks/useFalconRouteDelete'
import {useFalconRouteExport} from '../hooks/useFalconRouteExport'
import {useFalconRouteUpload} from '../hooks/useFalconRouteUpload'
import type {RouteTaskModel} from '../hooks/useRouteTask'
import {FalconCollectDeleteDialog} from './FalconCollectDeleteDialog'
import {FalconConnection} from './FalconConnection'
import {RouteTaskFileActions} from './RouteTaskFileActions'
import {RouteWriteConfirmation} from './RouteWriteConfirmation'

export function FalconRouteSettings({
    task,
    targetDeviceTypeCode,
    collect,
    onRouteWritten,
}: {
    task: RouteTaskModel
    targetDeviceTypeCode: number | undefined
    collect: FalconCollectModel
    onRouteWritten: (location: string) => void
}) {
    const items = task.entries.map((entry) =>
        entry.kind === 'contour'
            ? {
                  kind: 'contour' as const,
                  unitUid: entry.uid,
                  mode: entry.mode,
                  pointNo: entry.pointNo,
              }
            : {kind: 'route' as const, unitUid: entry.uid, measureRouteId: entry.measureRouteId},
    )
    const routeName = task.name
    const [toFile, setToFile] = useState(false)
    const modeId = useId()
    const deletion = useFalconRouteDelete(collect)
    const upload = useFalconRouteUpload(collect, items, routeName, onRouteWritten)
    const file = useFalconRouteExport(
        items,
        routeName,
        toFile,
        collect.target?.hubUid ?? collect.connection.discovery?.hubUid,
    )
    const {routes} = collect
    const entries = routes.isError ? undefined : routes.data?.routes
    return (
        <aside
            className="bg-surface min-w-0 space-y-4 rounded p-4"
            aria-label="Команды анализатора"
        >
            <FalconConnection collect={collect} />
            <label htmlFor={modeId} className="flex items-center gap-2 text-sm">
                <Checkbox
                    id={modeId}
                    checked={toFile}
                    disabled={file.busy || collect.busy}
                    onCheckedChange={(checked) => {
                        upload.cancel()
                        setToFile(checked === true)
                    }}
                />
                В файл *.zld
            </label>
            <div className="flex flex-wrap gap-2" aria-label="Команды обмена маршрутами">
                <Button
                    size="sm"
                    disabled={collect.busy || (toFile ? !file.canExport : !upload.canPrepare)}
                    onClick={toFile ? file.exportRoute : upload.open}
                >
                    <ArrowUpFromLine aria-hidden="true" />
                    {toFile ? 'Маршрут в файл' : 'Маршрут в анализатор'}
                </Button>
                <Button
                    size="sm"
                    variant="outline"
                    disabled={!collect.target || collect.busy || routes.isFetching}
                    onClick={upload.read}
                >
                    <ArrowDownToLine aria-hidden="true" />
                    Прочитать каталог
                </Button>
            </div>
            <Button
                size="sm"
                variant="outline"
                disabled={!deletion.canOpen}
                aria-label="Список маршрутов"
                title="Список маршрутов"
                onClick={deletion.open}
            >
                <List aria-hidden="true" />
                Список маршрутов
            </Button>
            <FalconCollectDeleteDialog model={deletion} />
            <RouteTaskFileActions
                task={task}
                exchangeBusy={collect.busy || file.busy || deletion.opened}
                analyzerName="Falcon"
                targetDeviceTypeCode={targetDeviceTypeCode}
                allowLegacySettings={false}
            />
            {upload.locked && (
                <DataState tone="partial" title="Прочитайте каталог перед повторной записью" />
            )}
            {collect.target && routes.isFetching && (
                <DataState tone="loading" title="Чтение каталога Falcon…" />
            )}
            {entries?.length === 0 && <DataState title="В каталоге Falcon нет маршрутов" />}
            {!!entries?.length && (
                <Table aria-label="Маршруты в анализаторе" className="text-xs">
                    <TableHeader className="bg-gray-5">
                        <TableRow>
                            <TableHead scope="col">Маршрут</TableHead>
                            <TableHead scope="col">Дата измерения</TableHead>
                            <TableHead scope="col">Выполнено</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {entries.map((entry) => (
                            <TableRow key={entry.routeLocation} className="hover:bg-accent-10">
                                <TableCell className="wrap-break-word whitespace-normal">
                                    {entry.routeName}
                                    <div className="text-ink-muted">{entry.routeLocation}</div>
                                </TableCell>
                                <TableCell>{entry.dateDisplay ?? '—'}</TableCell>
                                <TableCell>
                                    {entry.percentageCompletion == null
                                        ? '—'
                                        : `${entry.percentageCompletion}%`}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
            <RouteWriteConfirmation
                analyzer="Falcon"
                route={upload.prepared}
                busy={collect.busy}
                onCancel={upload.cancel}
                onWrite={upload.execute}
            />
        </aside>
    )
}
