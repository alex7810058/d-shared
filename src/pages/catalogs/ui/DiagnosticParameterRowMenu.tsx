import {useRef, type ReactElement} from 'react'

import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuTrigger,
} from '@/shared/ui/context-menu'

export function DiagnosticParameterRowMenu({
    children,
    onCopy,
}: {
    children: ReactElement
    onCopy: () => void
}) {
    const openingForm = useRef(false)
    return (
        <ContextMenu>
            <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
            <ContextMenuContent
                onCloseAutoFocus={(event) => {
                    if (openingForm.current) event.preventDefault()
                    openingForm.current = false
                }}
            >
                <ContextMenuItem
                    onSelect={() => {
                        openingForm.current = true
                        onCopy()
                    }}
                >
                    Создать по примеру
                </ContextMenuItem>
            </ContextMenuContent>
        </ContextMenu>
    )
}
