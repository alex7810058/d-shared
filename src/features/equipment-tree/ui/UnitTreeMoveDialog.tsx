import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {useUnitTreeMove} from '../hooks/useUnitTreeMove'

export function UnitTreeMoveDialog({
    move,
    protectedDraft,
}: {
    move: ReturnType<typeof useUnitTreeMove>
    protectedDraft?: boolean
}) {
    const pending = move.pending
    if (!pending || move.verificationDismissed) return null
    const canClose = !move.working
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) move.cancel()
            }}
        >
            <DialogContent showCloseButton={canClose && !move.needsVerification}>
                <DialogTitle>Перемещение агрегата</DialogTitle>
                <DialogDescription>
                    Папка «{pending.destinationName}». Итоговый порядок после перемещения «
                    {pending.unitName}».
                </DialogDescription>
                <ol className="max-h-52 list-decimal overflow-y-auto pl-6 text-sm">
                    {pending.destinationUnits.map(({id, name}) => (
                        <li key={id}>{name}</li>
                    ))}
                </ol>
                {move.needsVerification && (
                    <output>
                        Результат записи пока не подтверждён. Повторите проверку данных.
                    </output>
                )}
                <DialogFooter>
                    {canClose && (
                        <Button variant="outline" onClick={move.cancel}>
                            {move.needsVerification ? 'Закрыть' : 'Отмена'}
                        </Button>
                    )}
                    <Button
                        disabled={move.working || (protectedDraft && !move.needsVerification)}
                        onClick={() => void move.saveOrVerify()}
                    >
                        {move.working
                            ? 'Проверка…'
                            : move.needsVerification
                              ? 'Проверить снова'
                              : 'Сохранить'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
