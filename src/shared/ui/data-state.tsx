import {CircleAlert, Info, LoaderCircle} from 'lucide-react'
import type {ReactNode} from 'react'

import {cn} from '@/shared/lib/utils'

export function DataState({
    title,
    tone = 'empty',
    children,
    action,
    className,
}: {
    title: string
    tone?: 'loading' | 'empty' | 'error' | 'partial' | 'ready'
    children?: ReactNode
    action?: ReactNode
    className?: string
}) {
    const Icon =
        tone === 'loading'
            ? LoaderCircle
            : tone === 'error' || tone === 'partial'
              ? CircleAlert
              : Info
    return (
        <div
            role={tone === 'error' ? 'alert' : 'status'}
            className={cn(
                'border-gray-10 bg-gray-5 flex items-start gap-3 rounded border p-4 text-sm',
                className,
            )}
        >
            <Icon
                aria-hidden="true"
                className={cn(
                    'text-icon mt-0.5 size-5 shrink-0',
                    tone === 'loading' && 'motion-safe:animate-spin',
                    tone === 'error' && 'text-critical-text',
                )}
            />
            <div className="min-w-0 flex-1 wrap-break-word">
                <p className="font-medium">{title}</p>
                {children && <div className="text-ink-muted mt-1 leading-5">{children}</div>}
                {action && <div className="mt-3">{action}</div>}
            </div>
        </div>
    )
}
