import {Fragment, useState} from 'react'

import {useHierarchyNames} from '@/entities/application-settings'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'

import type {useStd3300ReceptionPacket} from '../hooks/useStd3300ReceptionPacket'
import {getStd3300PreviewDetails} from '../utils/std3300-reception-preview'
import {ReceptionRecordEditor} from './ReceptionRecordEditor'

type Reception = ReturnType<typeof useStd3300ReceptionPacket>

function UnpackRecord({
    view,
    reception,
}: {
    view: NonNullable<Reception['view']>
    reception: Reception
}) {
    const [editing, setEditing] = useState(false)
    const {unit} = useHierarchyNames()
    const entry = view.records[view.index]
    if (!entry) return null

    const {target, status, replacement} = view.report
    const details = getStd3300PreviewDetails(entry.record, entry.number, unit)
    if (replacement && !view.replacementAccepted) {
        const time = replacement.time.slice(0, 19).replace('T', ' ')
        return (
            <>
                <p className="text-sm">
                    {replacement.scope === 'aggregate'
                        ? `В архиве есть измерения агрегата «${target?.unitId}» за ${time}. Заменить этот набор?`
                        : 'В архиве уже есть такая запись. Заменить её?'}
                </p>
                <DialogFooter>
                    <Button variant="outline" disabled={reception.busy} onClick={reception.close}>
                        Отмена
                    </Button>
                    <Button
                        variant="outline"
                        disabled={reception.busy}
                        onClick={() => reception.handleReplacement('keep')}
                    >
                        Оставить
                    </Button>
                    <Button
                        disabled={reception.busy}
                        onClick={() => reception.handleReplacement('replace')}
                    >
                        Заменить
                    </Button>
                </DialogFooter>
            </>
        )
    }
    if (editing) {
        return (
            <ReceptionRecordEditor
                record={{
                    source: {
                        pointNo: entry.record.pointNo,
                        directionCode: entry.record.direction & 0x1f,
                    },
                    proposedTarget: target
                        ? {
                              uid: target.uid,
                              pointNo: target.pointNo,
                              directionCode: target.direction,
                          }
                        : null,
                }}
                busy={reception.busy}
                onEdit={({uid, pointNo, directionCode}) => {
                    reception.editTarget({uid, pointNo, direction: directionCode})
                    setEditing(false)
                }}
                onDiscard={() => setEditing(false)}
                onFinish={reception.close}
            />
        )
    }

    return (
        <>
            <section aria-label="Текущая запись" className="space-y-3">
                <p className="text-muted-foreground text-sm">
                    Запись {view.index + 1} из {view.pending.packet.recordCount}
                </p>
                {status === 'existing' && <p className="text-sm">Запись уже в архиве</p>}
                <dl className="grid grid-cols-2 gap-1 text-sm">
                    {details.map(([label, value, key]) => (
                        <Fragment key={key ?? label}>
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd className="wrap-anywhere">{value === '' ? '—' : (value ?? '—')}</dd>
                        </Fragment>
                    ))}
                    {view.editedTarget && target && (
                        <>
                            <dt className="text-muted-foreground">Назначение</dt>
                            <dd className="wrap-anywhere">
                                {target.unitId}, опора {target.pointNo}
                            </dd>
                        </>
                    )}
                </dl>
            </section>
            <DialogFooter className="flex-wrap">
                <Button variant="outline" disabled={reception.busy} onClick={reception.close}>
                    Отмена
                </Button>
                <Button
                    variant="outline"
                    disabled={reception.busy}
                    onClick={() => reception.handleRecord('skipUnit')}
                >
                    Пропустить агрегат
                </Button>
                <Button
                    variant="outline"
                    disabled={reception.busy}
                    onClick={() => reception.handleRecord('skip')}
                >
                    Пропустить запись
                </Button>
                <Button
                    variant="outline"
                    disabled={reception.busy}
                    onClick={() => setEditing(true)}
                >
                    Редактор
                </Button>
                {status === 'error' && (
                    <Button
                        variant="outline"
                        disabled={reception.busy}
                        onClick={reception.checkCurrent}
                    >
                        Проверить и продолжить
                    </Button>
                )}
                <Button
                    disabled={reception.busy || (status !== 'ready' && status !== 'existing')}
                    onClick={() => reception.handleRecord(status === 'existing' ? 'skip' : 'apply')}
                >
                    {status === 'existing' ? 'Далее' : 'Распаковать'}
                </Button>
            </DialogFooter>
        </>
    )
}

export function Std3300UnpackDialog({reception}: {reception: Reception}) {
    const {view, opening} = reception
    return (
        <Dialog
            open={opening || !!view}
            onOpenChange={(open) => {
                if (!open) reception.close()
            }}
        >
            <DialogContent
                aria-describedby={undefined}
                className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
                showCloseButton={false}
            >
                <DialogHeader>
                    <DialogTitle>Распаковка</DialogTitle>
                </DialogHeader>
                {opening ? (
                    <DataState tone="loading" title="Открываем принятые записи…" />
                ) : (
                    view && (
                        <UnpackRecord
                            key={`${view.pending.packet.batchId}:${view.index}`}
                            view={view}
                            reception={reception}
                        />
                    )
                )}
            </DialogContent>
        </Dialog>
    )
}
