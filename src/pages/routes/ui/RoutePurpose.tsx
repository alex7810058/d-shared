import type {ReactNode} from 'react'

import {ScrollArea} from '@/shared/ui/scroll-area'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {TabsContent} from '@/shared/ui/tabs'

import type {RoutesPageModel} from '../hooks/useRoutes'

export function RoutePurpose({
    model,
    count = model.route?.items.length,
    children,
}: {
    model: RoutesPageModel
    count?: number
    children?: ReactNode
}) {
    const value = model.diagnostic ? 'diagnostic' : 'measurement'
    return (
        <SegmentedControl
            aria-label="Назначение маршрута"
            listClassName="mx-2 my-2 shrink-0 self-start"
            options={[
                {
                    value: 'measurement',
                    ariaLabel: 'Измерительный',
                    label: `Измерения${!model.diagnostic && count != null ? ` ${count}` : ''}`,
                },
                {
                    value: 'diagnostic',
                    ariaLabel: 'Расчётный',
                    label: `Расчётные${model.diagnostic && count != null ? ` ${count}` : ''}`,
                },
            ]}
            value={value}
            onValueChange={(next) => {
                const linked = model.route?.raw.measureRouteId
                if (
                    next === 'measurement' &&
                    model.diagnostic &&
                    typeof linked === 'number' &&
                    linked > 0 &&
                    model.route?.raw.measureRouteUnavailable !== true
                ) {
                    model.openLinkedMeasurement(linked)
                } else {
                    model.select('purpose', next === 'diagnostic' ? next : '')
                }
            }}
            className="min-h-0 flex-1 gap-0"
        >
            <TabsContent value="measurement" className="min-h-0">
                <ScrollArea className="h-full">{!model.diagnostic && children}</ScrollArea>
            </TabsContent>
            <TabsContent value="diagnostic" className="min-h-0">
                <ScrollArea className="h-full">{model.diagnostic && children}</ScrollArea>
            </TabsContent>
        </SegmentedControl>
    )
}
