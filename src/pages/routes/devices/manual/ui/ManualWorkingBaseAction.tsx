import {FolderOpen} from 'lucide-react'
import {useId} from 'react'

import {EquipmentSelect} from '@/features/equipment-tree'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {RouteNavigation} from '../../../hooks/useRouteProtection'
import {RouteNavigationGuard} from '../../../ui/RouteNavigationGuard'
import {RouteActionButton} from '../../../ui/UnavailableRouteAction'
import type {useManualWorkingBase} from '../hooks/useManualWorkingBase'

const label = 'Загрузить маршрут из рабочей базы'

/** Показывает выбор агрегата и подтверждения загрузки открытого вида маршрута. */
export function ManualWorkingBaseAction({
    model,
    navigation,
    routeTypeName,
    disabled,
}: {
    model: ReturnType<typeof useManualWorkingBase>
    navigation: RouteNavigation
    routeTypeName: string | undefined
    disabled: boolean
}) {
    const id = useId()
    const preview = model.plan?.preview
    const title = model.warnOutside
        ? 'В маршруте есть опоры вне диапазона'
        : preview
          ? 'Подтвердите замену маршрута'
          : label
    const sourceLabel = model.sources.find(({sourceId}) => sourceId === model.sourceUid)?.name
    return (
        <>
            <RouteActionButton
                variant="ghost"
                size="icon-sm"
                aria-label={label}
                title={label}
                disabled={disabled || model.active}
                onClick={() => model.setOpen(true)}
            >
                <FolderOpen />
            </RouteActionButton>
            <Dialog open={model.open} onOpenChange={model.setOpen}>
                <DialogContent showCloseButton={!model.busy}>
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogDescription>
                            {routeTypeName ? `Маршрут «${routeTypeName}»` : 'Текущий маршрут'}
                            {preview && sourceLabel && ` из агрегата «${sourceLabel}»`}
                        </DialogDescription>
                    </DialogHeader>
                    {model.warnOutside ? (
                        <p className="text-sm">
                            Опоры {preview?.outOfRangeFulcrums.join(', ')} вне диапазона агрегата
                            назначения. Загрузить функции этих опор?
                        </p>
                    ) : preview ? (
                        <p className="text-sm">
                            Функций в источнике — {preview.sourceItemCount}. В текущем маршруте —{' '}
                            {preview.targetItemCount}. Заменить состав открытого маршрута?
                        </p>
                    ) : (
                        <>
                            {model.units.isError && (
                                <DataState
                                    tone="error"
                                    title="Не удалось загрузить агрегаты"
                                    action={
                                        <Button
                                            variant="outline"
                                            onClick={() => void model.units.refetch()}
                                        >
                                            Повторить
                                        </Button>
                                    }
                                />
                            )}
                            {model.units.isSuccess && !model.sources.length && (
                                <DataState title="В рабочей базе нет других агрегатов" />
                            )}
                            <label htmlFor={id} className="grid gap-2 text-sm">
                                Агрегат источника
                                <EquipmentSelect
                                    kind="aggregate"
                                    id={id}
                                    label="Агрегат источника"
                                    value={model.sourceUid}
                                    disabled={model.busy || model.units.isFetching}
                                    options={model.sources.map(({sourceId, name, unitId}) => ({
                                        value: sourceId,
                                        label: name,
                                        identifier: unitId,
                                    }))}
                                    onValueChange={model.selectUnit}
                                />
                            </label>
                        </>
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={model.busy}
                            onClick={() => model.setOpen(false)}
                        >
                            Отмена
                        </Button>
                        <Button
                            disabled={
                                model.busy ||
                                disabled ||
                                (!preview && (!model.sourceUid || model.units.isFetching))
                            }
                            onClick={() => void model.proceed()}
                        >
                            {model.warnOutside
                                ? 'Загрузить с отсутствующими опорами'
                                : preview
                                  ? 'Заменить маршрут'
                                  : 'Загрузить маршрут'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {model.active && (
                <RouteNavigationGuard blocker={navigation.blocker} saving={model.busy} />
            )}
        </>
    )
}
