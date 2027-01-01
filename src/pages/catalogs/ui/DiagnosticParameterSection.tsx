import {ChevronDown} from 'lucide-react'
import type {ReactNode} from 'react'

import {Button} from '@/shared/ui/button'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/shared/ui/collapsible'

export function DiagnosticParameterSection({
    title,
    description,
    children,
    keepMounted,
    open,
    onOpenChange,
}: {
    title: string
    description?: string
    children: ReactNode
    keepMounted?: true
    open?: boolean
    onOpenChange?: (open: boolean) => void
}) {
    return (
        <Collapsible defaultOpen open={open} onOpenChange={onOpenChange} className="space-y-2">
            <h3>
                <CollapsibleTrigger asChild>
                    <Button
                        type="button"
                        variant="ghost"
                        className="group h-auto min-h-6 justify-start gap-2 px-0 text-left text-lg font-bold whitespace-normal hover:bg-transparent"
                    >
                        <ChevronDown
                            aria-hidden="true"
                            className="size-6! shrink-0 p-1 transition-transform group-data-[state=closed]:-rotate-90"
                        />
                        {title}
                    </Button>
                </CollapsibleTrigger>
            </h3>
            <CollapsibleContent
                {...(keepMounted ? {forceMount: true, hidden: !open} : {})}
                className="catalog-fields space-y-3"
            >
                {description && <p className="text-muted-foreground">{description}</p>}
                {children}
            </CollapsibleContent>
        </Collapsible>
    )
}
