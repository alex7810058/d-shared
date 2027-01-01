import type {ReactNode} from 'react'

import {PageHeader} from '@/shared/ui/page-header'

type AppPageProps = {
    headerBreadcrumb?: ReactNode
    headerMain: ReactNode
    headerTabs?: ReactNode
    content: ReactNode
}

export function AppPage({headerBreadcrumb, headerMain, headerTabs, content}: AppPageProps) {
    return (
        <div className="flex h-full min-h-0 flex-col bg-[#f5f6f7]">
            <PageHeader
                className="relative shrink-0 bg-white px-6.25 py-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.05),0_1px_3px_1px_rgba(0,0,0,0.05)] select-none"
                heading={
                    <div className="w-full">
                        {headerBreadcrumb && (
                            <div className="mb-[8px] min-h-5">{headerBreadcrumb}</div>
                        )}
                        <div className="mb-[16px]">{headerMain}</div>
                    </div>
                }
            >
                {headerTabs && <div>{headerTabs}</div>}
            </PageHeader>
            <div className="min-h-0 flex-1 overflow-hidden">{content}</div>
        </div>
    )
}
