import {cn} from '@/shared/lib/utils'

import type {AppListItemProps} from './types'

/** Отображает содержимое пункта с необязательными элементами по краям. */
export function AppListItem({prepend, children, append, size}: AppListItemProps) {
    const side =
        'flex items-start justify-center pt-1.25 [&_.icon]:flex [&_.icon]:w-8 [&_.icon]:justify-center [&_.icon]:pt-0.75'
    return (
        <div className={cn('flex min-h-8 grow rounded-[6px]', size === 'sm' && 'min-h-6.5')}>
            {prepend && (
                <div className={cn(side, 'min-w-[16px]', size === 'sm' && 'pt-px')}>{prepend}</div>
            )}
            <div
                className={cn(
                    'min-h-full grow [&_a]:block [&_a]:min-h-full [&_a]:w-full [&_a]:py-[4px] [&_a]:pr-[8px] [&_a]:pl-0.5 [&_a]:leading-[1.3] [&_.block]:block [&_.block]:min-h-full [&_.block]:w-full [&_.block]:py-[4px] [&_.block]:pr-[8px] [&_.block]:pl-0.5 [&_.block]:leading-[1.3] [&_button]:block [&_button]:min-h-full [&_button]:w-full [&_button]:py-[4px] [&_button]:pr-[8px] [&_button]:pl-0.5 [&_button]:leading-[1.3]',
                    size === 'sm' && '[&_a]:px-0 [&_a]:pt-0.5 [&_a]:pb-px',
                )}
            >
                {children}
            </div>
            {append && <div className={cn(side, 'pl-1.5', size === 'sm' && 'pt-px')}>{append}</div>}
        </div>
    )
}
