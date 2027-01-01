import type {ReactNode} from 'react'

import {PageHeader} from '@/shared/ui/page-header'
import {SelectField} from '@/shared/ui/select-field'

import type {RoutesPageModel} from '../hooks/useRoutes'
import {CurrentAnalyzer} from './CurrentAnalyzer'

/** Общая шапка измерительного и расчётного маршрутов. */
export function RouteHeaderFrame({
    page,
    selection,
    title,
    routeDevice,
    actions,
    children,
}: {
    page: RoutesPageModel
    selection?: {
        value: string
        selectedLabel?: string
        options: {value: string; label: string}[]
        select: (value: string) => void
    }
    title?: string
    routeDevice?: string | null
    actions: ReactNode
    children?: ReactNode
}) {
    return (
        <PageHeader
            className="border-gray-10 bg-surface border-b px-4 py-3 sm:px-6"
            rowClassName="items-center gap-x-6 gap-y-2"
            heading={
                <div className="min-w-0">
                    <p className="text-ink-muted mb-1 text-xs">
                        {page.selectedPath.length
                            ? page.selectedPath.join(' / ')
                            : (page.selectedName ?? `Агрегат №${page.uid}`)}
                    </p>
                    <div className="font-ui flex flex-wrap items-center gap-x-3 text-2xl leading-8">
                        {selection ? (
                            <SelectField
                                id="aggregate-route"
                                aria-label="Маршрут агрегата"
                                className="text-icon-action max-w-full min-w-0 rounded-sm border-transparent bg-transparent px-0 text-2xl shadow-none"
                                value={selection.value}
                                selectedLabel={selection.selectedLabel}
                                onValueChange={selection.select}
                                options={selection.options}
                            />
                        ) : (
                            <h1>{title}</h1>
                        )}
                        {routeDevice === undefined ? (
                            <CurrentAnalyzer />
                        ) : routeDevice ? (
                            <p className="text-ink-muted text-sm">{routeDevice}</p>
                        ) : null}
                    </div>
                </div>
            }
            actions={actions}
        >
            {children}
        </PageHeader>
    )
}
