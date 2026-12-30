import * as ScrollAreaPrimitive from '@radix-ui/react-scroll-area'
import * as React from 'react'

import {cn} from '@/shared/lib/utils'

function ScrollArea({
    className,
    children,
    orientation = 'both',
    type = 'auto',
    viewportRef,
    viewportClassName,
    viewportProps,
    contentClassName,
    ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.Root> & {
    orientation?: 'vertical' | 'horizontal' | 'both'
    viewportRef?: React.Ref<HTMLDivElement>
    viewportClassName?: string
    viewportProps?: Omit<
        React.ComponentProps<typeof ScrollAreaPrimitive.Viewport>,
        'children' | 'ref' | 'className'
    >
    contentClassName?: string
}) {
    return (
        <ScrollAreaPrimitive.Root
            data-slot="scroll-area"
            type={type}
            className={cn('relative min-h-0 min-w-0 overflow-hidden', className)}
            {...props}
        >
            <ScrollAreaPrimitive.Viewport
                ref={viewportRef}
                data-slot="scroll-area-viewport"
                tabIndex={0}
                className={cn(
                    'focus-visible:ring-ring/50 size-full max-h-[inherit] rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:outline-1',
                    viewportClassName,
                )}
                {...viewportProps}
            >
                {contentClassName ? <div className={contentClassName}>{children}</div> : children}
            </ScrollAreaPrimitive.Viewport>
            {orientation !== 'horizontal' && <ScrollBar />}
            {orientation !== 'vertical' && <ScrollBar orientation="horizontal" />}
            <ScrollAreaPrimitive.Corner />
        </ScrollAreaPrimitive.Root>
    )
}

function ScrollBar({
    className,
    orientation = 'vertical',
    ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>) {
    return (
        <ScrollAreaPrimitive.ScrollAreaScrollbar
            data-slot="scroll-area-scrollbar"
            orientation={orientation}
            className={cn(
                'flex touch-none p-px transition-colors select-none',
                orientation === 'vertical' && 'h-full w-2.5 border-l border-l-transparent',
                orientation === 'horizontal' && 'h-2.5 flex-col border-t border-t-transparent',
                className,
            )}
            {...props}
        >
            <ScrollAreaPrimitive.ScrollAreaThumb
                data-slot="scroll-area-thumb"
                className="bg-border relative flex-1 rounded-full"
            />
        </ScrollAreaPrimitive.ScrollAreaScrollbar>
    )
}

/** Прокручивает содержимое вертикальной панели, оставляя место у нижнего края и под полосу прокрутки. */
function ScrollPanel({
    className,
    contentClassName,
    ...props
}: Pick<
    React.ComponentProps<typeof ScrollArea>,
    'children' | 'aria-label' | 'className' | 'contentClassName'
>) {
    return (
        <ScrollArea
            {...props}
            orientation="vertical"
            className={cn('flex flex-1 flex-col', className)}
            viewportClassName="min-h-0 overscroll-contain [&>div]:block!"
            contentClassName={cn('pr-3 pb-5', contentClassName)}
        />
    )
}

export {ScrollArea, ScrollBar, ScrollPanel}
