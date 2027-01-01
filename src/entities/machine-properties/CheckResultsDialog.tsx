import type {ReactNode} from 'react'

import {Dialog, DialogContent, DialogTitle} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {useCheckResultsDrag} from './useCheckResultsDrag'

/** Оставляет результаты рядом с редактором, пока оператор исправляет конфигурацию. */
export function CheckResultsDialog({
    title,
    children,
    dismiss,
    restoreFocus,
}: {
    title: string
    children: ReactNode
    dismiss: () => void
    restoreFocus: () => void
}) {
    const {position, content, handle} = useCheckResultsDrag()
    return (
        <Dialog
            open
            modal={false}
            onOpenChange={(open) => {
                if (!open) dismiss()
            }}
        >
            <DialogContent
                ref={content}
                aria-describedby={undefined}
                onInteractOutside={(event) => event.preventDefault()}
                onCloseAutoFocus={(event) => {
                    event.preventDefault()
                    restoreFocus()
                }}
                className="pointer-events-auto flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0 transition-none sm:max-w-2xl"
                style={
                    position && {
                        left: `clamp(0px, ${position.left}px, 100vw - min(42rem, 100vw - 2rem))`,
                        top: `clamp(0px, ${position.top}px, 100svh - 4rem)`,
                        translate: 'none',
                    }
                }
            >
                <DialogTitle className="m-0 cursor-move touch-none select-none" {...handle}>
                    {title}
                </DialogTitle>
                <ScrollArea
                    orientation="vertical"
                    className="min-h-0"
                    viewportClassName="max-h-[calc(100svh-6rem)]"
                    contentClassName="p-6"
                >
                    {children}
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}
