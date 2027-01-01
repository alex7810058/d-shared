import type {ReactElement} from 'react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'

/** Запрашивает подтверждение перед изменением состава диагностического правила. */
export function RuleRemovalDialog({
    children,
    title,
    description,
    blocked,
    onConfirm,
}: {
    children: ReactElement
    title: string
    description: string
    blocked: boolean
    onConfirm: () => void
}) {
    return (
        <Dialog>
            <DialogTrigger asChild>{children}</DialogTrigger>
            <DialogContent showCloseButton={false}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription className="wrap-anywhere">{description}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <DialogClose asChild>
                        <Button type="button" variant="outline">
                            Отмена
                        </Button>
                    </DialogClose>
                    <DialogClose asChild>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={blocked}
                            onClick={onConfirm}
                        >
                            Удалить
                        </Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
