import {RefreshCw} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {RouteNavigationGuard} from '../../../ui/RouteNavigationGuard'
import {RouteActionButton} from '../../../ui/UnavailableRouteAction'
import {useStd3300DeviceCorrection} from '../hooks/useStd3300DeviceCorrection'

/** Подтверждает приведение скопированных функций к параметрам СТД-3300. */
export function Std3300DeviceCorrectionDialog({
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
    const model = useStd3300DeviceCorrection(route, page, onActiveChange)
    return (
        <>
            <RouteActionButton
                variant="ghost"
                size="icon-sm"
                aria-label="Привести маршрут к выбранному прибору"
                title="Привести маршрут к выбранному прибору"
                disabled={disabled || model.busy || !!model.plan || !!model.recovery}
                onClick={() => void model.prepare()}
            >
                <RefreshCw />
            </RouteActionButton>
            <Dialog
                open={!!model.plan || !!model.recovery}
                onOpenChange={(open) => !open && !model.recovery && model.cancel()}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {model.recovery
                                ? 'Проверьте результат коррекции'
                                : 'Привести маршрут к СТД-3300'}
                        </DialogTitle>
                        <DialogDescription>
                            {model.recovery
                                ? 'Повторная запись заблокирована до проверки сохранения.'
                                : `Приборные параметры функций будут приведены к СТД-3300. Было функций ${model.plan?.base.items.length ?? 0}, останется ${model.plan?.items.length ?? 0}.`}
                        </DialogDescription>
                    </DialogHeader>
                    {!!model.plan?.removedItemIds.length && (
                        <p className="text-sm">
                            Будут удалены повторяющиеся или близкие по частоте функции №{' '}
                            {model.plan.removedItemIds.join(', ')}.
                        </p>
                    )}
                    <DialogFooter>
                        {!model.recovery && (
                            <Button variant="outline" disabled={model.busy} onClick={model.cancel}>
                                Отмена
                            </Button>
                        )}
                        <Button
                            disabled={model.busy || (!model.recovery && disabled)}
                            onClick={() => void model.finish(!!model.recovery)}
                        >
                            {model.recovery ? 'Проверить сохранение' : 'Применить коррекцию'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {model.active && (
                <RouteNavigationGuard blocker={page.routeNavigation.blocker} saving={model.busy} />
            )}
        </>
    )
}
