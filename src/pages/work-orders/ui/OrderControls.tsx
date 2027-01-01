import {createContext} from 'react'
import type {ComponentProps, ReactNode} from 'react'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/shared/ui/dialog'
import {
    ScrollableTable,
    Table,
    TableHeader,
    TableBody,
    TableHead,
    TableRow,
} from '@/shared/ui/table'
import {Tooltip, TooltipTrigger, TooltipContent} from '@/shared/ui/tooltip'

export const OrderHeaderActions = createContext<HTMLElement | null>(null)
export function Action({
    tip,
    children,
    className,
    variant = 'ghost',
    ...props
}: ComponentProps<typeof Button> & {tip: string}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    aria-label={tip}
                    variant={variant}
                    className={cn('rounded-sm font-normal', className)}
                    {...props}
                >
                    {children}
                </Button>
            </TooltipTrigger>
            <TooltipContent>{tip}</TooltipContent>
        </Tooltip>
    )
}
export function Grid({
    head,
    children,
    scrollLabel,
}: {
    head: string[]
    children: ReactNode
    scrollLabel?: string
}) {
    const OrderTable = scrollLabel ? ScrollableTable : Table
    return (
        <OrderTable
            aria-label={scrollLabel}
            containerClassName={scrollLabel ? 'max-h-[min(560px,50dvh)]' : undefined}
            className="[&_th]:text-muted-foreground [&_td]:px-5 [&_td]:py-3 [&_th]:px-5"
        >
            <TableHeader className={cn('bg-gray-5', scrollLabel && 'sticky top-0 z-10')}>
                <TableRow>
                    {head.map((h) => (
                        <TableHead key={h}>{h}</TableHead>
                    ))}
                </TableRow>
            </TableHeader>
            <TableBody>{children}</TableBody>
        </OrderTable>
    )
}
export function Window({
    title,
    description,
    close,
    children,
    busy = false,
    wide = false,
}: {
    title: string
    description: string
    close: () => void
    children: ReactNode
    busy?: boolean
    wide?: boolean
}) {
    return (
        <Dialog
            open
            onOpenChange={(v) => {
                if (!v && !busy) close()
            }}
        >
            <DialogContent
                showCloseButton={!busy}
                className={cn('max-h-[94dvh] overflow-auto sm:max-w-2xl', wide && 'sm:max-w-6xl')}
            >
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
                {children}
            </DialogContent>
        </Dialog>
    )
}
