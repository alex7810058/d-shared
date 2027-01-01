import type {ReactNode} from 'react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

export function ReceivedDataDialog({
    title,
    routeName,
    open,
    busy,
    canSave,
    onClose,
    onSave,
    extraActions,
    contentClassName,
    children,
}: {
    title: string
    routeName?: string
    open: boolean
    busy: boolean
    canSave: boolean
    onClose: () => void
    onSave: () => void
    extraActions?: ReactNode
    contentClassName?: string
    children: ReactNode
}) {
    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!next && !busy) onClose()
            }}
        >
            <DialogContent className={contentClassName}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{routeName}</DialogDescription>
                </DialogHeader>
                {children}
                <DialogFooter>
                    {extraActions}
                    <Button variant="outline" disabled={busy} onClick={onClose}>
                        Закрыть
                    </Button>
                    <Button disabled={busy || !canSave} onClick={onSave}>
                        Сохранить
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
