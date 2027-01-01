import {FolderOpen} from 'lucide-react'
import {useId} from 'react'

import {EquipmentSelect} from '@/features/equipment-tree'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {SelectField} from '@/shared/ui/select-field'

import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {RouteNavigationGuard} from '../../../ui/RouteNavigationGuard'
import {RouteActionButton} from '../../../ui/UnavailableRouteAction'
import {measurementRouteOptions} from '../../../utils/route-selection'
import {useStd3300WorkingBase} from '../hooks/useStd3300WorkingBase'

/** Загружает маршрут выбранного агрегата рабочей базы в текущее определение. */
export function Std3300WorkingBaseDialog({
    route,
    page,
    disabled,
    onActiveChange,
}: {
    route: MeasureRoute
    page: RoutesPageModel
    disabled: boolean
    onActiveChange: (active: boolean) => void
}) {
    const model = useStd3300WorkingBase(route, page, onActiveChange)
    const id = useId()
    const outside = model.plan?.contract.outOfRangeSourceFulcrums ?? []
    return (
        <>
            <RouteActionButton
                variant="ghost"
                size="icon-sm"
                aria-label="Загрузить маршрут из рабочей базы"
                title="Загрузить маршрут из рабочей базы"
                disabled={disabled || model.busy}
                onClick={() => model.setOpen(true)}
            >
                <FolderOpen />
            </RouteActionButton>
            <Dialog open={model.open} onOpenChange={model.setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Загрузить маршрут из рабочей базы</DialogTitle>
                        <DialogDescription>
                            Состав текущего маршрута будет заменён функциями выбранного источника.
                        </DialogDescription>
                    </DialogHeader>
                    {model.recovery ? (
                        <DataState tone="partial" title="Результат замены требует проверки">
                            Повторная запись заблокирована до проверки сохранения.
                        </DataState>
                    ) : model.plan ? (
                        <>
                            <p className="text-sm">
                                Будет загружено функций — {model.plan.items.length}. Текущих функций
                                — {route.items.length}.
                            </p>
                            {outside.length > 0 && (
                                <label className="flex items-start gap-2 text-sm">
                                    <Checkbox
                                        checked={model.confirmed}
                                        disabled={model.busy}
                                        onCheckedChange={(checked) =>
                                            model.setConfirmed(checked === true)
                                        }
                                    />
                                    Продолжить загрузку функций опор {outside.join(', ')},
                                    отсутствующих в диапазоне текущего агрегата
                                </label>
                            )}
                        </>
                    ) : (
                        <>
                            {(model.units.isError || model.sources.isError) && (
                                <DataState
                                    tone="error"
                                    title="Не удалось загрузить источники"
                                    action={
                                        <Button
                                            variant="outline"
                                            onClick={() => {
                                                void model.units.refetch()
                                                if (model.sourceUid) void model.sources.refetch()
                                            }}
                                        >
                                            Повторить
                                        </Button>
                                    }
                                />
                            )}
                            <label htmlFor={id + '-unit'} className="grid gap-2 text-sm">
                                Агрегат источника
                                <EquipmentSelect
                                    kind="aggregate"
                                    id={id + '-unit'}
                                    label="Агрегат источника"
                                    value={model.sourceUid}
                                    disabled={model.busy || model.units.isPending}
                                    options={(model.units.data ?? [])
                                        .filter((unit) => unit.kind === 'unit')
                                        .map(({sourceId, name, unitId}) => ({
                                            value: sourceId,
                                            label: name,
                                            identifier: unitId,
                                        }))}
                                    onValueChange={model.selectUnit}
                                />
                            </label>
                            <label htmlFor={id + '-route'} className="grid gap-2 text-sm">
                                Тип маршрута источника
                                <SelectField
                                    id={id + '-route'}
                                    aria-label="Маршрут источника"
                                    className="w-full min-w-0"
                                    placeholder="Выберите маршрут"
                                    value={model.sourceId}
                                    disabled={
                                        model.busy || !model.sourceUid || model.sources.isFetching
                                    }
                                    options={measurementRouteOptions(
                                        (model.sources.data ?? []).filter(
                                            (source) =>
                                                source.items.length > 0 &&
                                                (source.id !== route.id ||
                                                    source.uid !== route.uid),
                                        ),
                                        page.types?.data ?? [],
                                    )}
                                    onValueChange={model.setSourceId}
                                />
                            </label>
                        </>
                    )}
                    <DialogFooter>
                        {!model.recovery && (
                            <Button
                                variant="outline"
                                disabled={model.busy}
                                onClick={() => (model.plan ? model.back() : model.setOpen(false))}
                            >
                                {model.plan ? 'Назад' : 'Отмена'}
                            </Button>
                        )}
                        <Button
                            disabled={
                                model.busy ||
                                (!model.plan && !model.recovery && !model.sourceId) ||
                                (outside.length > 0 && !model.confirmed && !model.recovery)
                            }
                            onClick={() =>
                                void (model.recovery
                                    ? model.finish(true)
                                    : model.plan
                                      ? model.finish()
                                      : model.prepare())
                            }
                        >
                            {model.recovery
                                ? 'Проверить сохранение'
                                : model.plan
                                  ? 'Заменить маршрут'
                                  : 'Загрузить маршрут'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {model.open && (
                <RouteNavigationGuard blocker={page.routeNavigation.blocker} saving={model.busy} />
            )}
        </>
    )
}
