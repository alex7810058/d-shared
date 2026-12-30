import {useId} from 'react'

import type {AcousticRecord} from '@/features/measurement-selection/model/spectra'
import {
    describeScalarType,
    formatScalarNumber,
    scalarLowerSetpoint,
} from '@/features/measurement-selection/utils/utils'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'

export function ScalarSetpointsDialog({
    record,
    trigger,
    onClose,
}: {
    record: AcousticRecord
    trigger: HTMLButtonElement
    onClose: () => void
}) {
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose()
            }}
        >
            <DialogContent
                className="gap-4 p-4 sm:max-w-120"
                onCloseAutoFocus={(event) => {
                    event.preventDefault()
                    trigger.focus()
                }}
            >
                <DialogHeader>
                    <DialogTitle className="-mx-4 -mt-4 min-h-14 py-2">
                        Просмотр параметра
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        Значение и доступные уставки для выбранной записи.
                    </DialogDescription>
                </DialogHeader>
                <fieldset className="border-gray-10 grid gap-3 rounded border p-3">
                    <legend className="px-1 font-medium">Параметр</legend>
                    <ScalarField label="Тип" value={describeScalarType(record)} />
                    <ScalarField label="Значение" value={formatScalarNumber(record.value)} />
                </fieldset>
                <fieldset className="border-gray-10 grid gap-3 rounded border p-3">
                    <legend className="px-1 font-medium">Уставки параметра</legend>
                    <ScalarField
                        label="Нижняя"
                        value={formatScalarNumber(scalarLowerSetpoint(record))}
                    />
                    <ScalarField label="Верхняя" value={formatScalarNumber(record.upperSetpoint)} />
                </fieldset>
                <DialogFooter showCloseButton />
            </DialogContent>
        </Dialog>
    )
}

function ScalarField({label, value}: {label: string; value: string}) {
    const fieldId = useId()
    return (
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3">
            <label htmlFor={fieldId}>{label}</label>
            <Input id={fieldId} readOnly value={value} />
        </div>
    )
}
