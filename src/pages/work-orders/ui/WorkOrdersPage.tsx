import {useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import {DataState} from '@/shared/ui/data-state'
import {PageHeader} from '@/shared/ui/page-header'
import {SectionTabsList, SectionTabsTrigger, Tabs, TabsContent} from '@/shared/ui/tabs'
import {TooltipProvider} from '@/shared/ui/tooltip'

import {useRepairTarget} from '../hooks/useRepairList'
import {Inspection} from './Inspection'
import {OrderHeaderActions} from './OrderControls'
import {RepairList} from './RepairList'
import {UnitOrder} from './UnitOrder'

export function WorkOrdersPage() {
    const {selected, tab, state} = useEquipmentSelection()
    const [actions, setActions] = useState<HTMLDivElement | null>(null)
    const unit = selected?.kind === 'unit' ? selected : null
    const [mode, setMode] = useState('repair')
    const {target, onOpen} = useRepairTarget(selected?.id, unit ? Number(unit.sourceId) : undefined)
    const placement = selected?.kind === 'placement' && tab === 'aggregates' ? selected : null
    return (
        <TooltipProvider delayDuration={400}>
            <Tabs value={placement ? mode : 'repair'} onValueChange={setMode} className="bg-white">
                <PageHeader
                    className="border-gray-10 border-b bg-white px-[clamp(16px,3.34vw,64px)] pt-8 pb-2"
                    title={selected?.name ?? 'Наряды'}
                    actions={<div ref={setActions} />}
                    rowClassName="items-center gap-4"
                    titleClassName="min-w-0 wrap-anywhere text-[28px] leading-tight font-normal text-[#292929]"
                >
                    {placement && (
                        <SectionTabsList aria-label="Виды нарядов" className="mt-4">
                            <SectionTabsTrigger value="inspection">Обследование</SectionTabsTrigger>
                            <SectionTabsTrigger value="repair">Ремонт</SectionTabsTrigger>
                        </SectionTabsList>
                    )}
                </PageHeader>
                <div className="space-y-4 px-[clamp(16px,3.34vw,64px)] pt-4 pb-6">
                    {tab !== 'aggregates' ? (
                        <DataState title="Перейдите к рабочим агрегатам" />
                    ) : state === 'loading' ? (
                        <DataState tone="loading" title="Загрузка оборудования" />
                    ) : state === 'error' ? (
                        <DataState tone="error" title="Не удалось загрузить оборудование" />
                    ) : !selected ? (
                        <DataState title="Выберите предприятие, цех или агрегат в дереве оборудования" />
                    ) : unit ? (
                        <OrderHeaderActions.Provider value={actions}>
                            <UnitOrder key={unit.id} uid={Number(unit.sourceId)} target={target} />
                        </OrderHeaderActions.Provider>
                    ) : (
                        <>
                            <TabsContent value="inspection">
                                <Inspection placementId={Number(selected.sourceId)} />
                            </TabsContent>
                            <TabsContent value="repair">
                                <RepairList
                                    placementId={Number(selected.sourceId)}
                                    name={selected.name}
                                    onOpen={onOpen}
                                />
                            </TabsContent>
                        </>
                    )}
                </div>
            </Tabs>
        </TooltipProvider>
    )
}
