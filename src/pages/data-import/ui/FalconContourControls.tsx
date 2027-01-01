import {Plus} from 'lucide-react'
import {useId, useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {SegmentedControl} from '@/shared/ui/segmented-control'

export function FalconContourControls({
    unitSelected,
    entries,
    onAdd,
}: {
    unitSelected: boolean
    entries: {mode: 31 | 32; pointNo: number}[]
    onAdd: (mode: 31 | 32, pointNo: number) => void
}) {
    const [mode, setMode] = useState<'31' | '32'>('32')
    const [point, setPoint] = useState('1')
    const id = useId()
    const pointNo = mode === '32' ? 1 : Number(point)
    const valid = Number.isInteger(pointNo) && pointNo >= 1 && pointNo <= 99
    const duplicate = entries.some(
        (entry) => entry.mode === Number(mode) && entry.pointNo === pointNo,
    )
    const label = duplicate ? 'Контур добавлен' : 'Добавить контур'
    return (
        <div className="space-y-3">
            <SegmentedControl
                aria-label="Вид контурной диаграммы"
                value={mode}
                onValueChange={setMode}
                options={[
                    {value: '32', label: 'Основание'},
                    {value: '31', label: 'Опора'},
                ]}
            />
            {mode === '31' && (
                <label htmlFor={id} className="grid gap-2 text-sm">
                    Номер опоры
                    <Input
                        id={id}
                        type="number"
                        min={1}
                        max={99}
                        step={1}
                        value={point}
                        onChange={(event) => setPoint(event.target.value)}
                    />
                </label>
            )}
            <p className="text-ink-muted text-sm">Точек: {mode === '31' ? 13 : 24}</p>
            <Button
                size="sm"
                disabled={!unitSelected || !valid || duplicate}
                aria-label={label}
                title={label}
                onClick={() => onAdd(Number(mode) as 31 | 32, pointNo)}
            >
                <Plus aria-hidden="true" />
                {label}
            </Button>
        </div>
    )
}
