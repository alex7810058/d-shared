import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/shared/ui/select'

import {
    etalonRoutePositions,
    type EtalonRoutesRead,
    type RouteSelections,
    type WorkingRoutesRead,
} from '../../model/etalon-update-routes'
import {canChoose} from '../../utils/exchange-routes'

const emptyChoice = 'empty'

/** Показывает три позиции и выбор рабочего маршрута в каждой из них. */
export function AggregateEtalonRouteSlots({
    reverse,
    picks,
    onChange,
    etalon,
    working,
    busy,
    disabled,
    error,
}: {
    reverse: boolean
    picks: RouteSelections
    onChange: (picks: RouteSelections) => void
    etalon?: EtalonRoutesRead
    working?: WorkingRoutesRead
    busy: boolean
    disabled: boolean
    error?: string
}) {
    return (
        <fieldset className="grid gap-3" disabled={disabled}>
            <legend className="mb-2 font-medium">Позиции маршрутов</legend>
            {busy && <output>Чтение маршрутов…</output>}
            {error && <p role="alert">{error}</p>}
            {etalon && !etalon.initialized && <p>У эталона нет сохранённых позиций маршрутов.</p>}
            {etalonRoutePositions.map(({slot, label}) => {
                const mode = etalon?.modes.find((entry) => entry.slot === slot)
                const emptyLabel =
                    !reverse && mode?.routeId != null ? 'Создать новый маршрут' : 'Пусто'
                return (
                    <fieldset key={slot} className="grid gap-1 rounded border p-3">
                        <legend className="px-1">{label}</legend>
                        {mode && (
                            <p className="text-sm">
                                {reverse ? 'В эталоне сейчас' : 'Источник в эталоне'}{' '}
                                {mode.routeId === null
                                    ? '— пусто'
                                    : `— ${mode.name || 'Маршрут'} №${mode.routeId}`}
                            </p>
                        )}
                        <Select
                            value={picks[slot]}
                            disabled={
                                disabled ||
                                busy ||
                                !etalon ||
                                (!reverse && !etalon.initialized) ||
                                !working
                            }
                            onValueChange={(value) => {
                                const next: RouteSelections = [...picks]
                                next[slot] = value
                                onChange(next)
                            }}
                        >
                            <SelectTrigger
                                className="w-full"
                                aria-label={`${reverse ? 'Исходный маршрут' : 'Целевой маршрут'}, позиция ${slot}`}
                            >
                                <SelectValue placeholder="Выберите назначение" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectGroup>
                                    <SelectItem value={emptyChoice}>{emptyLabel}</SelectItem>
                                    {working?.routes
                                        .filter((route) => route.deletedAt === null)
                                        .map((route) => {
                                            const available = canChoose(route, reverse)
                                            const action =
                                                !reverse && mode?.routeId === null
                                                    ? 'Очистить '
                                                    : ''
                                            return (
                                                <SelectItem
                                                    key={route.id}
                                                    value={String(route.id)}
                                                    disabled={
                                                        !available ||
                                                        picks.some(
                                                            (pick, index) =>
                                                                index !== slot &&
                                                                pick === String(route.id),
                                                        )
                                                    }
                                                >
                                                    {action}
                                                    {route.name || 'Маршрут'} №{route.id}
                                                    {' · '}тип №{route.routeTypeId}
                                                    {!available && ' · есть привязка к прибору'}
                                                </SelectItem>
                                            )
                                        })}
                                </SelectGroup>
                            </SelectContent>
                        </Select>
                    </fieldset>
                )
            })}
        </fieldset>
    )
}
