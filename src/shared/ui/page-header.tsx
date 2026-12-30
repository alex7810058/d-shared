import type {ReactNode} from 'react'

import {cn} from '@/shared/lib/utils'

export function PageHeader({
    title,
    heading,
    subtitle,
    actions,
    children,
    className,
    rowClassName,
    titleClassName,
}: (
    | {title: ReactNode; subtitle?: ReactNode; titleClassName?: string; heading?: never}
    | {
          heading: ReactNode
          title?: never
          subtitle?: never
          titleClassName?: never
      }
) & {
    actions?: ReactNode
    children?: ReactNode
    className?: string
    rowClassName?: string
}) {
    const titleElement = <h1 className={titleClassName}>{title}</h1>

    return (
        <header className={className}>
            <div className={cn('flex flex-wrap justify-between', rowClassName)}>
                {heading ??
                    (subtitle == null ? (
                        titleElement
                    ) : (
                        <div>
                            {titleElement}
                            {subtitle}
                        </div>
                    ))}
                {actions}
            </div>
            {children}
        </header>
    )
}
