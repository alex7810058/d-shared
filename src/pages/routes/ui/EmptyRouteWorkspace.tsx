import type {ReactNode} from 'react'

import {PageHeader} from '@/shared/ui/page-header'
import {SelectField} from '@/shared/ui/select-field'

import type {RoutesPageModel} from '../hooks/useRoutes'
import {CurrentAnalyzer} from './CurrentAnalyzer'
import {RoutePurpose} from './RoutePurpose'
import {RouteSaveActions} from './RouteSaveActions'
import {RouteActionBar} from './UnavailableRouteAction'

export function EmptyRouteWorkspace({
    page,
    typeId,
    options,
    standard,
    selectorDisabled,
    add,
    addFunction,
    children,
}: {
    page: RoutesPageModel
    typeId: number | undefined
    options: {value: string; label: string}[]
    standard: ReactNode
    selectorDisabled: boolean
    add: ReactNode
    addFunction: boolean
    children: ReactNode
}) {
    return (
        <>
            <PageHeader
                className="border-gray-10 bg-surface border-b px-4 py-3 sm:px-6"
                rowClassName="items-center gap-x-6 gap-y-2"
                heading={
                    <div className="min-w-0">
                        <p className="text-ink-muted mb-1 text-xs">
                            {page.selectedPath.length
                                ? page.selectedPath.join(' / ')
                                : page.selectedName}
                        </p>
                        <div className="font-ui flex flex-wrap items-center gap-x-3 text-2xl leading-8">
                            <SelectField
                                aria-label="Маршрут агрегата"
                                className="text-icon-action max-w-full min-w-0 rounded-sm border-transparent bg-transparent px-0 text-2xl shadow-none"
                                value={`type:${typeId}`}
                                disabled={selectorDisabled}
                                options={options}
                                onValueChange={(value) => {
                                    if (value.startsWith('type:'))
                                        page.create({typeId: Number(value.slice(5))})
                                    else page.select('route', value)
                                }}
                            />
                            <CurrentAnalyzer />
                        </div>
                    </div>
                }
                actions={
                    <div
                        role="toolbar"
                        aria-label="Действия маршрута"
                        className="ml-auto flex flex-wrap gap-2"
                    >
                        {standard}
                        <RouteSaveActions canSave={false} canCancel={false} />
                    </div>
                }
            />
            <div className="border-gray-10 bg-surface grid min-h-60 overflow-hidden rounded-sm border lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(15rem,28%)_minmax(0,1fr)]">
                <div className="border-gray-10 flex min-h-0 flex-col border-b lg:border-r lg:border-b-0">
                    <RouteActionBar
                        label="Действия редактора"
                        addFulcrum={addFunction ? undefined : add}
                        addFunction={addFunction ? add : undefined}
                    />
                    <RoutePurpose model={page} count={0}>
                        <p className="text-ink-muted p-4 text-sm">В маршруте пока нет функций.</p>
                    </RoutePurpose>
                </div>
                {children}
            </div>
        </>
    )
}
