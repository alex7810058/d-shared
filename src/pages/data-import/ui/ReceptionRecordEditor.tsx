import {useQuery} from '@tanstack/react-query'
import {useId} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import {useHierarchyNames} from '@/entities/application-settings'
import {EquipmentSelect} from '@/features/equipment-tree'
import {equipmentRepository} from '@/features/equipment-tree/api/equipment-repository'
import {queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

type RecordAddress = {uid: number; pointNo: number; directionCode: number}

export function ReceptionRecordEditor({
    record,
    busy,
    onEdit,
    onDiscard,
    onFinish,
}: {
    record: {
        source: Omit<RecordAddress, 'uid'>
        proposedTarget?: RecordAddress | null
    }
    busy: boolean
    onEdit: (target: RecordAddress) => void
    onDiscard: () => void
    onFinish: () => void
}) {
    const {unit} = useHierarchyNames()
    const units = useQuery({
        queryKey: queryKeys.dataImport.receptionCorrectionUnits,
        queryFn: () => equipmentRepository.getUnits(),
        retry: false,
    })
    const form = useForm({
        defaultValues: {
            uid: record.proposedTarget?.uid.toString() ?? '',
            pointNo: String(
                record.proposedTarget?.pointNo ??
                    (record.source.pointNo > 0 ? record.source.pointNo : ''),
            ),
            directionCode: String(
                record.proposedTarget?.directionCode ?? record.source.directionCode,
            ),
        },
    })
    const uid = useWatch({control: form.control, name: 'uid'})
    const direction = useWatch({control: form.control, name: 'directionCode'})
    const selectableUnits = units.data?.filter((unit) => Number(unit.sourceId) > 0) ?? []
    const uidId = useId()
    const pointId = useId()
    const directionId = useId()
    return (
        <form
            className="space-y-4"
            onSubmit={form.handleSubmit((values) => {
                const uid = Number(values.uid),
                    pointNo = Number(values.pointNo),
                    directionCode = Number(values.directionCode)
                if (
                    Number.isSafeInteger(uid) &&
                    uid > 0 &&
                    Number.isSafeInteger(pointNo) &&
                    pointNo > 0 &&
                    [1, 2, 4].includes(directionCode)
                )
                    onEdit({uid, pointNo, directionCode})
                else toast.warning('Выберите агрегат, направление и положительный номер опоры')
            })}
        >
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_5.5rem_minmax(0,1fr)]">
                <div className="min-w-0 space-y-2">
                    <Label htmlFor={uidId} className="text-base">
                        {unit}
                    </Label>
                    <EquipmentSelect
                        kind="aggregate"
                        id={uidId}
                        className="max-w-64"
                        value={uid}
                        disabled={busy || units.isLoading || units.isError}
                        options={selectableUnits.map(({sourceId, name, unitId}) => ({
                            value: sourceId,
                            label: name,
                            identifier: unitId,
                        }))}
                        onValueChange={(value) => form.setValue('uid', value)}
                    />
                </div>
                <div className="min-w-0 space-y-2">
                    <Label htmlFor={pointId} className="text-base">
                        Опора
                    </Label>
                    <Input
                        id={pointId}
                        type="number"
                        min="1"
                        disabled={busy}
                        {...form.register('pointNo', {required: true})}
                    />
                </div>
                <div className="min-w-0 space-y-2">
                    <Label htmlFor={directionId} className="text-base">
                        Направление измерения
                    </Label>
                    <Select
                        value={direction}
                        disabled={busy}
                        onValueChange={(value) => form.setValue('directionCode', value)}
                    >
                        <SelectTrigger id={directionId} className="w-full">
                            <SelectValue placeholder="Выберите" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="1">Вертикальное</SelectItem>
                            <SelectItem value="2">Горизонтальное</SelectItem>
                            <SelectItem value="4">Осевое</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={onDiscard}
                >
                    Без исправлений
                </Button>
                <Button type="submit" size="sm" disabled={busy || units.isError}>
                    OK
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={onFinish}
                >
                    Завершить
                </Button>
            </div>
            {units.isError && <span>Не удалось загрузить агрегаты</span>}
        </form>
    )
}
