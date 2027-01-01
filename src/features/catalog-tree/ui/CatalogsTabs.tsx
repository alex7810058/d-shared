import type {ReactNode} from 'react'

import {SectionTabsList, SectionTabsTrigger, Tabs, TabsContent} from '@/shared/ui/tabs'

import type {CatalogsTab} from '../model/types'

const TABS: {id: CatalogsTab; label: string}[] = [
    {id: 'bearings', label: 'Подшипники'},
    {id: 'defects', label: 'Дефекты'},
    {id: 'diagnostic-params', label: 'Диагностические параметры'},
    {id: 'repair-works', label: 'Рекомендации'},
]

type Props = {
    value: CatalogsTab
    onChange: (tab: CatalogsTab) => void
    children?: ReactNode
}

export function CatalogsTabs({value, onChange, children}: Props) {
    return (
        <Tabs
            className="bg-workspace-bg font-catalogs h-full min-h-0 gap-2.5"
            value={value}
            onValueChange={(next) => {
                const tab = TABS.find((item) => item.id === next)
                if (tab) onChange(tab.id)
            }}
        >
            <header className="shrink-0 space-y-4 bg-white px-4 pt-8 pb-2 text-black sm:px-16">
                <h1 className="text-[28px] font-normal">Справочники</h1>
                <SectionTabsList aria-label="Справочники" className="shadow-none">
                    {TABS.map((tab) => (
                        <SectionTabsTrigger
                            key={tab.id}
                            value={tab.id}
                            className="hover:bg-gray-100 data-[state=active]:bg-white data-[state=active]:shadow-[0_1px_2px_rgb(0_0_0/0.10)]"
                            onClick={() => {
                                if (value !== tab.id) onChange(tab.id)
                            }}
                        >
                            {tab.label}
                        </SectionTabsTrigger>
                    ))}
                </SectionTabsList>
            </header>
            {TABS.map((tab) => (
                <TabsContent
                    key={tab.id}
                    value={tab.id}
                    className="mx-2 min-h-0 overflow-hidden border-r border-gray-200 bg-white sm:mx-8"
                >
                    {tab.id === value && children}
                </TabsContent>
            ))}
        </Tabs>
    )
}
