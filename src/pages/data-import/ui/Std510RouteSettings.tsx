import {ArrowDownToLine, ArrowUpFromLine} from 'lucide-react'
import {useForm, useWatch} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import type {RouteTaskModel} from '../hooks/useRouteTask'
import {useStd510RouteUpload} from '../hooks/useStd510RouteUpload'
import {RouteTaskFileActions} from './RouteTaskFileActions'
import {RouteWriteConfirmation} from './RouteWriteConfirmation'
import {StdUsbConnectionState} from './StdUsbConnectionState'

export function Std510RouteSettings({
    task,
    exchangeBusy,
    targetDeviceTypeCode,
    connectionMessage,
}: {
    task: RouteTaskModel
    exchangeBusy: boolean
    targetDeviceTypeCode: number | undefined
    connectionMessage?: string | null
}) {
    const form = useForm<{sensitivity: number}>({
        defaultValues: {sensitivity: 0},
        mode: 'onChange',
    })
    const sensitivity = useWatch({control: form.control, name: 'sensitivity'})
    const {errors, isValid} = form.formState
    const selections = task.entries.filter((entry) => entry.kind !== 'contour')
    const upload = useStd510RouteUpload(selections, task.name, isValid ? sensitivity : undefined)
    const busy = upload.busy || exchangeBusy
    return (
        <aside
            className="bg-surface min-w-0 space-y-4 rounded p-4"
            aria-label="Команды анализатора"
        >
            <StdUsbConnectionState message={connectionMessage} />
            <label htmlFor="std510-sensitivity" className="grid max-w-56 gap-1 text-sm">
                Чувствительность, мВ/g
                <Input
                    id="std510-sensitivity"
                    aria-label="Чувствительность, мВ/g"
                    type="number"
                    min="0"
                    max="1000"
                    step="any"
                    disabled={busy || !!upload.prepared}
                    aria-invalid={!!errors.sensitivity}
                    {...form.register('sensitivity', {
                        valueAsNumber: true,
                        required: true,
                        min: 0,
                        max: 1000,
                    })}
                />
                <span className="text-ink-muted text-xs">0 — автоматическое определение</span>
            </label>
            <div className="flex flex-wrap gap-2" aria-label="Команды обмена маршрутами">
                <Button size="sm" disabled={busy || !upload.canPrepare} onClick={upload.prepare}>
                    <ArrowUpFromLine aria-hidden="true" />
                    Маршрут в анализатор
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={upload.read}>
                    <ArrowDownToLine aria-hidden="true" />
                    Прочитать каталог
                </Button>
            </div>
            <RouteTaskFileActions
                task={task}
                exchangeBusy={busy}
                analyzerName="СТД-510"
                targetDeviceTypeCode={targetDeviceTypeCode}
            />
            {!!upload.inventory?.length && (
                <Table className="text-xs" aria-label="Маршруты в анализаторе">
                    <TableHeader className="bg-gray-5">
                        <TableRow>
                            <TableHead scope="col">Слот</TableHead>
                            <TableHead scope="col">Маршрут</TableHead>
                            <TableHead scope="col">Измерено</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {upload.inventory.map((entry) => (
                            <TableRow key={entry.slot} className="hover:bg-accent-10">
                                <TableCell>{entry.slot}</TableCell>
                                <TableCell className="wrap-break-word whitespace-normal">
                                    {entry.name}
                                </TableCell>
                                <TableCell>{entry.measuredPoints}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
            <RouteWriteConfirmation
                analyzer="СТД-510"
                route={upload.prepared ?? undefined}
                busy={busy}
                onCancel={upload.cancel}
                onWrite={upload.execute}
            />
        </aside>
    )
}
