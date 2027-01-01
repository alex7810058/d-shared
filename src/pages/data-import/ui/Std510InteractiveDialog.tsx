import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'
import {Progress} from '@/shared/ui/progress'

import type {Std510LegacyUnpackReport} from '../api/std510-legacy-unpack'
import type {useStd510InteractiveReception} from '../hooks/useStd510InteractiveReception'
import {
    describeStd510Measurement,
    describeStd510RecordIssues,
    getStd510DirectionName,
} from '../utils/std510-record-display'
import {describeStd510PartialRead} from '../utils/utils'
import {ReceptionRecordEditor} from './ReceptionRecordEditor'
import {Std510InventorySelection} from './Std510InventorySelection'
import {Std510RecordPreview} from './Std510RecordPreview'

type Reception = ReturnType<typeof useStd510InteractiveReception>

function formatDate(value: string) {
    return value.replace(
        /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}:\d{2}).*)?$/,
        (_, year, month, day, time) => `${day}.${month}.${year}${time ? ` ${time}` : ''}`,
    )
}

function ReportSummary({report}: {report: Std510LegacyUnpackReport}) {
    const partialRead = describeStd510PartialRead(report)
    return (
        <output className="flex flex-wrap gap-x-4 text-base">
            {report.date && <span>Дата измерения: {formatDate(report.date)}</span>}
            <span>Всего записей: {report.measurementCount}</span>
            {partialRead && <span>{partialRead}</span>}
        </output>
    )
}

function UnpackStep({report, reception}: {report: Std510LegacyUnpackReport; reception: Reception}) {
    const [editing, setEditing] = useState(false)
    const {busy} = reception
    const record = report.currentRecord
    const replacement = report.replacement
    const number = report.currentRecordIndex === null ? null : report.currentRecordIndex + 1
    return (
        <>
            <DialogHeader>
                <DialogTitle>
                    {editing ? `Редактировать имя записи ${number ?? ''}` : 'Распаковка'}
                </DialogTitle>
            </DialogHeader>
            <ReportSummary report={report} />
            {report.currentRecordIndex !== null && report.measurementCount > 0 && !editing && (
                <Progress
                    aria-label={`Распаковано ${report.currentRecordIndex} из ${report.measurementCount}`}
                    value={Math.min(
                        100,
                        (100 * report.currentRecordIndex) / report.measurementCount,
                    )}
                />
            )}
            {replacement ? (
                <>
                    <p className="text-base">
                        {replacement.reopened && 'Данные архива изменились. '}
                        {replacement.kind === 'aggregate'
                            ? `Для агрегата «${replacement.unitId}» обнаружены спектры за ${formatDate(replacement.date)}. Обновить эти данные?`
                            : `Запись для агрегата «${replacement.unitId}» уже есть в базе. Обновить?`}
                    </p>
                    {!replacement.canReplace && (
                        <p className="text-base">
                            Архив содержит слишком много записей для обновления за одну операцию.
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            disabled={busy || !replacement.canReplace}
                            onClick={reception.replace}
                        >
                            Да
                        </Button>
                        <Button variant="outline" disabled={busy} onClick={reception.keep}>
                            Нет
                        </Button>
                        <Button variant="outline" disabled={busy} onClick={reception.close}>
                            Отмена
                        </Button>
                    </DialogFooter>
                </>
            ) : (
                record && (
                    <>
                        <div className="space-y-2 rounded-md border p-4 text-base">
                            <p className="font-medium">Запись: {number}</p>
                            <p className="text-muted-foreground">
                                {[
                                    record.source.unitId,
                                    record.source.pointNo > 0 && `опора ${record.source.pointNo}`,
                                    getStd510DirectionName(record.source.directionCode),
                                    describeStd510Measurement(record),
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </p>
                            {describeStd510RecordIssues(record) && (
                                <p>{describeStd510RecordIssues(record)}</p>
                            )}
                            {editing && (
                                <ReceptionRecordEditor
                                    record={record}
                                    busy={busy}
                                    onEdit={reception.edit}
                                    onDiscard={() => setEditing(false)}
                                    onFinish={reception.close}
                                />
                            )}
                        </div>
                        {!editing && (
                            <DialogFooter className="items-end sm:flex-wrap">
                                <Button
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => setEditing(true)}
                                >
                                    Редактор
                                </Button>
                                <Button
                                    disabled={
                                        busy || !record.proposedTarget || Boolean(record.conflict)
                                    }
                                    onClick={reception.unpack}
                                >
                                    Распаковать
                                </Button>
                                <fieldset className="flex gap-2 rounded-md border px-2 pb-2">
                                    <legend className="px-1 text-sm">Пропустить</legend>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        title="Пропустить запись"
                                        disabled={busy}
                                        onClick={reception.skip}
                                    >
                                        Запись
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        title="Пропустить следующие записи с тем же именем агрегата"
                                        disabled={busy}
                                        onClick={reception.skipName}
                                    >
                                        Имя
                                    </Button>
                                </fieldset>
                                <Button variant="outline" disabled={busy} onClick={reception.close}>
                                    Отмена
                                </Button>
                            </DialogFooter>
                        )}
                    </>
                )
            )}
        </>
    )
}

function InventoryStep({
    inventory,
    reception,
}: {
    inventory: NonNullable<NonNullable<Reception['session']>['inventory']>
    reception: Reception
}) {
    const [slots, setSlots] = useState<number[]>([])
    const [unrouted, setUnrouted] = useState(false)
    return (
        <>
            <DialogHeader>
                <DialogTitle>Маршруты</DialogTitle>
            </DialogHeader>
            <Std510InventorySelection
                device={inventory}
                routes={inventory.routes}
                unroutedPointCount={inventory.unroutedPointCount}
                selectedSlots={slots}
                includeUnrouted={unrouted}
                onSlotsChange={setSlots}
                onUnroutedChange={setUnrouted}
            />
            <DialogFooter>
                <Button variant="outline" disabled={reception.busy} onClick={reception.close}>
                    Отмена
                </Button>
                <Button
                    disabled={reception.busy || (!slots.length && !unrouted)}
                    onClick={() => reception.capture(slots, unrouted)}
                >
                    Принять
                </Button>
            </DialogFooter>
        </>
    )
}

export function Std510InteractiveDialog({reception}: {reception: Reception}) {
    const {session, busy} = reception
    const screen = session?.screen
    const report = session?.report
    return (
        <Dialog
            open={Boolean(screen)}
            onOpenChange={(open) => {
                if (!open && !busy) reception.close()
            }}
        >
            <DialogContent
                aria-describedby={undefined}
                onInteractOutside={(event) => event.preventDefault()}
                className={
                    screen === 'unpack'
                        ? 'max-h-[90vh] overflow-auto sm:max-w-2xl'
                        : screen === 'view'
                          ? 'flex max-h-[90dvh] flex-col gap-3 overflow-hidden sm:max-w-5xl'
                          : 'max-h-[90vh] overflow-auto sm:max-w-5xl'
                }
            >
                {session?.screen === 'inventory' && session.inventory && (
                    <InventoryStep inventory={session.inventory} reception={reception} />
                )}
                {screen === 'unpack' && report && (
                    <UnpackStep key={report.revision} report={report} reception={reception} />
                )}
                {screen === 'view' && report && (
                    <>
                        <DialogHeader>
                            <DialogTitle>Просмотр</DialogTitle>
                        </DialogHeader>
                        <ReportSummary report={report} />
                        <Std510RecordPreview
                            report={report}
                            busy={busy}
                            onShowRecords={reception.showRecords}
                        />
                        <DialogFooter className="shrink-0 flex-row items-end justify-end">
                            {reception.canUnpack && (
                                <fieldset className="rounded-md border px-2 pb-2">
                                    <legend className="px-1 text-sm">Распаковка</legend>
                                    <Button size="sm" disabled={busy} onClick={reception.start}>
                                        Файл
                                    </Button>
                                </fieldset>
                            )}
                            <Button variant="outline" disabled={busy} onClick={reception.close}>
                                Выход
                            </Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    )
}
