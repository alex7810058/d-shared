import {Checkbox} from '@/shared/ui/checkbox'

export function Std510InventorySelection({
    device,
    routes,
    unroutedPointCount,
    selectedSlots,
    includeUnrouted,
    onSlotsChange,
    onUnroutedChange,
}: {
    device?: {model?: string; serialNumber?: number; programVersion?: string}
    routes: {slot: number; name: string; measuredPoints: number; routeIdentitySha256: string}[]
    unroutedPointCount: number
    selectedSlots: number[]
    includeUnrouted: boolean
    onSlotsChange: (slots: number[]) => void
    onUnroutedChange: (checked: boolean) => void
}) {
    return (
        <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Измерения в приборе</legend>
            {device && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
                    <dt>Модель</dt>
                    <dd>{device.model ?? 'СТД-510'}</dd>
                    {device.serialNumber !== undefined && (
                        <>
                            <dt>Заводской номер</dt>
                            <dd>{device.serialNumber}</dd>
                        </>
                    )}
                    {device.programVersion && (
                        <>
                            <dt>Версия программы</dt>
                            <dd>{device.programVersion}</dd>
                        </>
                    )}
                    <dt>Всего маршрутов</dt>
                    <dd>{routes.length}</dd>
                </dl>
            )}
            <label className="flex items-center gap-2 text-sm">
                <Checkbox
                    checked={includeUnrouted}
                    disabled={unroutedPointCount === 0}
                    onCheckedChange={(checked) => onUnroutedChange(checked === true)}
                />
                [ВНЕ МАРШРУТА] · № −1 · измерено {unroutedPointCount}
            </label>
            {routes.map((route) => (
                <label key={route.slot} className="flex items-center gap-2 text-sm">
                    <Checkbox
                        checked={selectedSlots.includes(route.slot)}
                        onCheckedChange={(checked) =>
                            onSlotsChange(
                                checked === true
                                    ? [...selectedSlots, route.slot]
                                    : selectedSlots.filter((slot) => slot !== route.slot),
                            )
                        }
                    />
                    {route.name} · № {route.slot} · измерено {route.measuredPoints}
                </label>
            ))}
        </fieldset>
    )
}
