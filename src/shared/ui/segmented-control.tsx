import type {KeyboardEventHandler, ReactNode} from 'react'

import {cn} from '@/shared/lib/utils'

import {Tabs, TabsList, TabsTrigger} from './tabs'

type Segment<T extends string> = {
    value: T
    label: ReactNode
    ariaLabel?: string
    disabled?: boolean
}

/** Единый сегментированный переключатель на shadcn Tabs с выбором одного варианта. */
export function SegmentedControl<T extends string>({
    value,
    onValueChange,
    onKeyDown,
    options,
    children,
    className,
    listClassName,
    'aria-label': label,
}: {
    value: T
    onValueChange: (value: T) => void
    onKeyDown?: KeyboardEventHandler<HTMLDivElement>
    options: readonly Segment<T>[]
    children?: ReactNode
    className?: string
    listClassName?: string
    'aria-label': string
}) {
    return (
        <Tabs
            value={value}
            onKeyDown={onKeyDown}
            onValueChange={(next) => {
                const option = options.find((item) => item.value === next)
                if (option && !option.disabled) onValueChange(option.value)
            }}
            className={cn('min-w-0', className)}
        >
            <TabsList
                aria-label={label}
                data-slot="segmented-control"
                className={cn(
                    'bg-gray-5 max-w-full rounded-full p-0 group-data-[orientation=horizontal]/tabs:h-8',
                    listClassName,
                )}
            >
                {options.map((option) => (
                    <TabsTrigger
                        key={option.value}
                        value={option.value}
                        disabled={option.disabled}
                        aria-label={option.ariaLabel}
                        className="data-[state=active]:border-primary data-[state=active]:bg-blue-10 data-[state=active]:text-primary h-8 flex-none rounded-full px-2 py-0 text-base font-normal data-[state=active]:shadow-none"
                    >
                        {option.label}
                    </TabsTrigger>
                ))}
            </TabsList>
            {children}
        </Tabs>
    )
}
