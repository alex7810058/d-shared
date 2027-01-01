import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {useStd500Editor} from '../hooks/useStd500Editor'

export function RoutePasteDialog({editor}: {editor: ReturnType<typeof useStd500Editor>}) {
    return (
        <Dialog
            open={!!editor.collision}
            onOpenChange={(open) => {
                if (!open && !editor.busy) editor.setCollision(null)
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Цель уже содержит функции</DialogTitle>
                    <DialogDescription>
                        Все функции выбранной группы будут заменены скопированными. Продолжить?
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button
                        variant="outline"
                        disabled={editor.busy}
                        onClick={() => editor.setCollision(null)}
                    >
                        Отмена
                    </Button>
                    {/* Временно скрыто: сервер может удалить другие дубли при удалении одной функции.
                    <Button variant="outline" disabled={editor.busy} onClick={() => void editor.resolveCollision('allow-duplicate')}>
                        Добавить с дублированием
                    </Button>
                    */}
                    <Button
                        disabled={editor.busy}
                        onClick={() => void editor.resolveCollision('replace')}
                    >
                        Заменить
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
