import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {Diagnosis} from '../model/diagnosis'

export function DiagnosisInfoDialog({
    open,
    onOpenChange,
    groups,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
    groups: NonNullable<Diagnosis['information']>
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-172" aria-describedby={undefined}>
                <DialogHeader>
                    <DialogTitle className="h-14 min-h-14 py-0">
                        Дополнительная информация
                    </DialogTitle>
                </DialogHeader>
                <ScrollArea className="max-h-100" contentClassName="space-y-3">
                    {groups.map((group, index) => (
                        <div key={group.title + index}>
                            <p>{group.title}</p>
                        </div>
                    ))}
                </ScrollArea>
                <DialogFooter>
                    <Button onClick={() => onOpenChange(false)}>Ок</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
