import {Bookmark} from 'lucide-react'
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

import type {useEtalonRoute} from '../hooks/useEtalonRoute'
import type {RouteNavigation} from '../hooks/useRouteProtection'
import {RouteNavigationGuard} from './RouteNavigationGuard'
import {RouteActionButton} from './UnavailableRouteAction'

const label = 'Загрузить маршрут из эталона'

/** Загружает из эталона только выбранный вид измерительного маршрута. */
export function EtalonRouteAction({
    model,
    navigation,
    routeTypeName,
    disabled,
}: {
    model: ReturnType<typeof useEtalonRoute>
    navigation: RouteNavigation
    routeTypeName?: string
    disabled: boolean
}) {
    const id = useId()
    const preview = model.plan?.preview
    const outside = preview?.outOfRangeFulcrums ?? []
    return (
        <>
            <RouteActionButton
                variant="ghost"
                size="icon-sm"
                aria-label={label}
                title={label}
                disabled={disabled || model.busy}
                onClick={() => model.setOpen(true)}
            >
                <Bookmark />
            </RouteActionButton>
            <Dialog open={model.open} onOpenChange={model.setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{label}</DialogTitle>
                        <DialogDescription>
                            {routeTypeName ? `Маршрут «${routeTypeName}»` : 'Текущий маршрут'}
                        </DialogDescription>
                    </DialogHeader>
                    {model.recovery ? (
                        <DataState tone="partial" title="Результат замены требует проверки" />
                    ) : preview ? (
                        <>
                            <p className="text-sm">
                                Заменить текущий состав? Будет загружено функций —{' '}
                                {preview.sourceItemCount}. Текущих функций —{' '}
                                {preview.targetItemCount}.
                            </p>
                            <p className="text-sm">
                                Назначение — {model.destination}
                                {model.sourceName && `, источник — «${model.sourceName}»`}.
                            </p>
                            <ul
                                aria-label="Функции из эталона"
                                className="max-h-44 space-y-1 overflow-y-auto rounded-md border p-2 text-sm"
                            >
                                {model.previewFunctions?.map(({key, label, enabled}) => (
                                    <li key={key}>
                                        {label}
                                        {!enabled && ' · выключена'}
                                    </li>
                                ))}
                            </ul>
                            {outside.length > 0 && (
                                <label className="flex items-start gap-2 text-sm">
                                    <Checkbox
                                        checked={model.confirmOutOfRange}
                                        disabled={model.busy}
                                        onCheckedChange={(checked) =>
                                            model.setConfirmOutOfRange(checked === true)
                                        }
                                    />
                                    Загрузить функции опор {outside.join(', ')}, отсутствующих в
                                    диапазоне текущего агрегата
                                </label>
                            )}
                        </>
                    ) : (
                        <>
                            {model.sources.isError && (
                                <DataState
                                    tone="error"
                                    title="Не удалось загрузить эталоны"
                                    action={
                                        <Button
                                            variant="outline"
                                            onClick={() => void model.sources.refetch()}
                                        >
                                            Повторить
                                        </Button>
                                    }
                                />
                            )}
                            {model.sources.isSuccess && !model.sources.data.length && (
                                <DataState title="В базе нет доступных эталонов" />
                            )}
                            <label htmlFor={id} className="grid gap-2 text-sm">
                                Эталон
                                <EquipmentSelect
                                    kind="etalon"
                                    id={id}
                                    value={model.sourceId}
                                    disabled={model.busy || model.sources.isFetching}
                                    options={(model.sources.data ?? []).map(({etalonId, name}) => ({
                                        value: String(etalonId),
                                        label: name,
                                        identifier: String(etalonId),
                                    }))}
                                    onValueChange={model.selectSource}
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
                                (!model.recovery &&
                                    (preview
                                        ? outside.length > 0 && !model.confirmOutOfRange
                                        : !model.sourceId || model.sources.isFetching))
                            }
                            onClick={() =>
                                void (model.recovery
                                    ? model.verify()
                                    : preview
                                      ? model.apply()
                                      : model.preview())
                            }
                        >
                            {model.recovery
                                ? 'Проверить сохранение'
                                : preview
                                  ? 'Заменить маршрут'
                                  : 'Загрузить маршрут'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {model.open && (
                <RouteNavigationGuard blocker={navigation.blocker} saving={model.busy} />
            )}
        </>
    )
}
