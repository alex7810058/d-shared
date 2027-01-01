import {useState} from 'react'

import {defaultHierarchy, useHierarchyNames} from '@/entities/application-settings'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'

import type {useStd500StagedReception} from '../hooks/useStd500StagedReception'
import {ReceptionRecordEditor} from './ReceptionRecordEditor'

const directions: Record<string, string> = {
    Vert: 'Вертикальное',
    Horz: 'Горизонтальное',
    Axial: 'Осевое',
}
const units: Record<string, string> = {Speed: 'Виброскорость', Accel: 'Виброускорение'}
const directionCodes: Record<string, number> = {Vert: 1, Horz: 2, Axial: 4}

type Reception = ReturnType<typeof useStd500StagedReception>
type BatchView = NonNullable<Reception['view']>

function Std500ReviewActions({
    reception,
    view,
    point,
}: {
    reception: Reception
    view: BatchView
    point: BatchView['batch']['points'][number]
}) {
    const [editing, setEditing] = useState(false)
    const {review} = view
    const disabled = reception.busy || !reception.canReview
    if (!review) return null
    if (editing) {
        const source = {
            pointNo: point.fulcrumNo ?? 0,
            directionCode: directionCodes[point.direction ?? ''] ?? 0,
        }
        return (
            <ReceptionRecordEditor
                record={{source, proposedTarget: review.resolvedTarget}}
                busy={disabled}
                onEdit={(target) => {
                    void reception.editCurrent(target)
                    setEditing(false)
                }}
                onDiscard={() => void reception.decideCurrent('skip')}
                onFinish={reception.close}
            />
        )
    }

    return review.conflict ? (
        <>
            <p>Запись уже есть в архиве. Обновить её?</p>
            <DialogFooter>
                <Button disabled={disabled} onClick={() => void reception.decideCurrent('replace')}>
                    Да
                </Button>
                <Button
                    variant="outline"
                    disabled={disabled}
                    onClick={() => void reception.decideCurrent('keep')}
                >
                    Нет
                </Button>
                <Button variant="outline" disabled={reception.busy} onClick={reception.close}>
                    Отмена
                </Button>
            </DialogFooter>
        </>
    ) : (
        <>
            {'reason' in review && <p>{review.reason}</p>}
            <DialogFooter>
                <Button variant="outline" disabled={disabled} onClick={() => setEditing(true)}>
                    Редактировать
                </Button>
                <Button
                    variant="outline"
                    disabled={disabled}
                    onClick={() => void reception.decideCurrent('skip')}
                >
                    Пропустить
                </Button>
                <Button
                    variant="outline"
                    disabled={disabled}
                    onClick={() => void reception.decideCurrent('skipName')}
                >
                    Пропустить по имени
                </Button>
                <Button
                    disabled={disabled || !review.resolvedTarget}
                    onClick={() => void reception.decideCurrent('save')}
                >
                    Распаковать
                </Button>
            </DialogFooter>
        </>
    )
}

export function Std500StagedReceptionDialog({
    reception,
    onCloseAutoFocus,
}: {
    reception: Reception
    onCloseAutoFocus: (event: Event) => void
}) {
    const {unit} = useHierarchyNames()
    const {view, busy} = reception
    const step = view?.index ?? null
    const points =
        view && (step === null ? view.batch.points : view.batch.points.slice(step, step + 1))
    const currentPoint = points?.[0]
    const target = step !== null ? view?.review?.resolvedTarget : undefined
    const targetDirection = target
        ? Object.keys(directionCodes).find(
              (direction) => directionCodes[direction] === target.directionCode,
          )
        : undefined
    return (
        <Dialog
            open={!!view}
            onOpenChange={(open) => {
                if (!open) reception.close()
            }}
        >
            <DialogContent
                aria-describedby={undefined}
                className="max-h-[90vh] overflow-auto sm:max-w-4xl"
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <DialogHeader>
                    <DialogTitle>
                        {step === null
                            ? 'Полученные данные СТД-500'
                            : view?.review
                              ? 'Распаковка'
                              : 'Пошаговая распаковка'}
                    </DialogTitle>
                </DialogHeader>
                {view && step !== null && (
                    <p className="text-ink-muted text-sm">
                        Запись {step + 1} из {view.batch.points.length}
                    </p>
                )}
                <table className="w-full text-left text-sm">
                    <thead>
                        <tr>
                            <th
                                className="p-2"
                                aria-label={unit.trim() ? undefined : defaultHierarchy.unit}
                            >
                                {unit}
                            </th>
                            <th className="p-2">{view?.fileName ? 'Комментарий' : 'Точка'}</th>
                            <th className="p-2">Опора</th>
                            <th className="p-2">Направление</th>
                            <th className="p-2">Время</th>
                            <th className="p-2">Параметр</th>
                            <th className="p-2">Величина</th>
                        </tr>
                    </thead>
                    <tbody>
                        {points?.map((point) => (
                            <tr key={point.recordId} className="border-t align-top">
                                <td className="p-2">
                                    {target?.unitId ?? point.aggregateName ?? '—'}
                                </td>
                                <td className="p-2">{point.pointName ?? '—'}</td>
                                <td className="p-2">{target?.pointNo ?? point.fulcrumNo ?? '—'}</td>
                                <td className="p-2">
                                    {directions[targetDirection ?? point.direction ?? ''] ??
                                        point.direction ??
                                        '—'}
                                </td>
                                <td className="p-2">{point.timestamp ?? '—'}</td>
                                <td className="p-2">
                                    <span>
                                        {point.functionTypeCode === 2
                                            ? `Сигнал (${point.sampleCount} отсч.)`
                                            : (point.rms ?? '—')}
                                    </span>
                                    {point.rms != null && (
                                        <span className="text-ink-muted ml-1 text-xs">
                                            {point.actualScalarAcsMode === 26 ||
                                            String(point.actualScalarAcsMode).toLowerCase() ===
                                                'peakfactor'
                                                ? 'Пик-фактор'
                                                : 'СКЗ'}
                                        </span>
                                    )}
                                </td>
                                <td className="p-2">
                                    {point.actualUnits
                                        ? (units[point.actualUnits] ?? point.actualUnits)
                                        : '—'}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {step !== null && view?.review && currentPoint && (
                    <Std500ReviewActions
                        key={currentPoint.recordId}
                        reception={reception}
                        view={view}
                        point={currentPoint}
                    />
                )}
                {step !== null && !view?.review && (
                    <DialogFooter>
                        <Button variant="outline" disabled={busy} onClick={reception.skip}>
                            Пропустить
                        </Button>
                        <Button disabled={busy} onClick={reception.saveCurrent}>
                            Сохранить запись
                        </Button>
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    )
}
