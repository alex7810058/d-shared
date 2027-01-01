import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import {directionLabel, std500ModeLabel} from '../../../utils/utils'
import type {useStd500Editor} from '../hooks/useStd500Editor'

export function RouteFulcrumReplacementDialog({
    editor,
}: {
    editor: ReturnType<typeof useStd500Editor>
}) {
    const target = editor.replacement
    const title =
        target?.action === 'replace-fulcrum-standard'
            ? `На опоре №${target.targetFulcrumNo} есть маршрут. Заменить?`
            : target?.action === 'replace-direction-standard'
              ? `На направлении «${directionLabel(target.targetDirection)}» опоры №${target.targetFulcrumNo} есть маршрут. Заменить?`
              : target?.action === 'replace-function'
                ? `На опоре №${target.targetFulcrumNo} уже есть функция «${directionLabel(target.targetDirection)} / ${std500ModeLabel(target.mode)}». Заменить?`
                : ''
    return (
        <Dialog
            open={target !== null}
            onOpenChange={(open) => {
                if (!open && !editor.busy) editor.dismissReplacement()
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>
                        {target?.action === 'replace-fulcrum-standard'
                            ? 'Функции этой опоры будут заменены стандартным набором СТД-500.'
                            : target?.action === 'replace-direction-standard'
                              ? 'Функции этого направления будут заменены стандартным набором СТД-500.'
                              : 'Существующая функция будет заменена стандартной функцией СТД-500.'}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button
                        variant="outline"
                        disabled={editor.busy}
                        onClick={editor.dismissReplacement}
                    >
                        Отмена
                    </Button>
                    <Button disabled={editor.busy} onClick={() => void editor.confirmReplacement()}>
                        {editor.busy ? 'Замена…' : 'Заменить'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
