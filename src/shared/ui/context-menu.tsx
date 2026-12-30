import * as ContextMenuPrimitive from '@radix-ui/react-context-menu'
import {Check} from 'lucide-react'
import type {ComponentProps} from 'react'

import {cn} from '@/shared/lib/utils'

function ContextMenu(props: ComponentProps<typeof ContextMenuPrimitive.Root>) {
    return <ContextMenuPrimitive.Root {...props} />
}

function ContextMenuTrigger(props: ComponentProps<typeof ContextMenuPrimitive.Trigger>) {
    return <ContextMenuPrimitive.Trigger data-slot="context-menu-trigger" {...props} />
}

function ContextMenuContent({
    className,
    ...props
}: ComponentProps<typeof ContextMenuPrimitive.Content>) {
    return (
        <ContextMenuPrimitive.Portal>
            <ContextMenuPrimitive.Content
                data-slot="context-menu-content"
                className={cn(
                    'border-stroke bg-surface text-ink z-50 min-w-52 rounded-sm border p-1 shadow-lg outline-none',
                    className,
                )}
                {...props}
            />
        </ContextMenuPrimitive.Portal>
    )
}

function ContextMenuItem({
    className,
    variant = 'default',
    ...props
}: ComponentProps<typeof ContextMenuPrimitive.Item> & {
    variant?: 'default' | 'destructive'
}) {
    return (
        <ContextMenuPrimitive.Item
            data-slot="context-menu-item"
            data-variant={variant}
            className={cn(
                'focus:bg-menu-hover flex cursor-default items-center rounded-sm px-2 py-2 text-sm outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50',
                variant === 'destructive' && 'text-critical-text',
                className,
            )}
            {...props}
        />
    )
}

export function ContextMenuCheckboxItem({
    className,
    children,
    ...props
}: ComponentProps<typeof ContextMenuPrimitive.CheckboxItem>) {
    return (
        <ContextMenuPrimitive.CheckboxItem
            data-slot="context-menu-checkbox-item"
            className={cn(
                'focus:bg-menu-hover flex cursor-default items-center justify-between gap-2 rounded-sm px-2 py-2 text-sm outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50',
                className,
            )}
            {...props}
        >
            {children}
            <ContextMenuPrimitive.ItemIndicator>
                <Check className="size-4" aria-hidden="true" />
            </ContextMenuPrimitive.ItemIndicator>
        </ContextMenuPrimitive.CheckboxItem>
    )
}

function ContextMenuSeparator({
    className,
    ...props
}: ComponentProps<typeof ContextMenuPrimitive.Separator>) {
    return (
        <ContextMenuPrimitive.Separator
            data-slot="context-menu-separator"
            className={cn('bg-gray-10 my-1 h-px', className)}
            {...props}
        />
    )
}

export {ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuSeparator}
