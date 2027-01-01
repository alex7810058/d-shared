import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {DiagnosisParameter} from '../model/diagnosis'

export function ParameterInfoDialog({
    parameter,
    close,
}: {
    parameter: DiagnosisParameter | null
    close: () => void
}) {
    return (
        <Dialog
            open={parameter !== null}
            onOpenChange={(open) => {
                if (!open) close()
            }}
        >
            <DialogContent className="sm:max-w-137" aria-describedby={undefined}>
                <DialogHeader>
                    <DialogTitle className="h-14 min-h-14 py-0">
                        Дополнительная информация
                    </DialogTitle>
                </DialogHeader>
                <ScrollArea className="max-h-100">
                    <p className="mb-3 font-medium">{parameter?.name}</p>
                    <p className="whitespace-pre-wrap">
                        {parameter?.info || 'Нет дополнительной информации'}
                    </p>
                </ScrollArea>
                <DialogFooter>
                    <Button onClick={close}>Ок</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
