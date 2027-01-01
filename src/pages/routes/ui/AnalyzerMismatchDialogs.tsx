import {useLayoutEffect, useState} from 'react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import {useRouteConversion} from '../hooks/useRouteConversion'
import type {RoutesPageModel} from '../hooks/useRoutes'
import type {MeasureRoute} from '../model/types'
import {RouteConversionDetails} from './RouteConversionDetails'
import {RouteNavigationGuard} from './RouteNavigationGuard'

type OpeningStep = 'mismatch' | 'keep-route' | 'done'

/** Подтверждает преобразование маршрута под выбранный прибор. */
export function AnalyzerMismatchDialogs({
    current,
    saved,
    route,
    page,
    target,
    undefinedSource = false,
    conversionBlocked = false,
    recoveryOnly = false,
    onActiveChange,
    onOpenRoute,
    openingScope = '',
}: {
    current: string
    saved: string
    route: MeasureRoute
    page: RoutesPageModel
    target: 16 | 18 | 21 | 22 | null
    undefinedSource?: boolean
    conversionBlocked?: boolean
    recoveryOnly?: boolean
    onActiveChange?: (active: boolean) => void
    onOpenRoute?: () => void
    openingScope?: string
}) {
    const [opening, setOpening] = useState<{scope: string; step: OpeningStep}>({
        scope: openingScope,
        step: 'mismatch',
    })
    const step = opening.scope === openingScope ? opening.step : 'mismatch'
    if (opening.scope !== openingScope) setOpening({scope: openingScope, step})
    const first = step === 'mismatch'
    const canStart =
        first &&
        !recoveryOnly &&
        !conversionBlocked &&
        !page.unavailable &&
        target !== null &&
        (!route.raw.deviceSnapshot || route.items.length > 0)
    const editor = useRouteConversion(route, page, canStart, () =>
        setOpening({scope: openingScope, step: 'done'}),
    )
    const checking = editor.applying || !!editor.recovery
    const active = canStart || editor.busy || checking
    useLayoutEffect(() => {
        onActiveChange?.(active)
        return () => onActiveChange?.(false)
    }, [active, onActiveChange])
    function openWithoutConversion() {
        editor.cancel()
        setOpening({scope: openingScope, step: first ? 'keep-route' : 'done'})
    }
    const plan = editor.plan
    const emptyPlan = plan && 'kind' in plan ? plan : null
    const conversionPlan = plan && !('kind' in plan) ? plan : null
    return (
        <>
            <Dialog
                open={editor.busy || checking || (!recoveryOnly && step !== 'done')}
                onOpenChange={(open) => {
                    if (!open && !editor.busy && !checking) openWithoutConversion()
                }}
            >
                <DialogContent showCloseButton={!checking}>
                    <DialogHeader>
                        <DialogTitle>
                            {editor.applying
                                ? 'Выполняется пересчёт маршрута'
                                : editor.recovery
                                  ? 'Проверьте результат пересчёта'
                                  : plan
                                    ? emptyPlan
                                        ? 'Подтвердите смену прибора маршрута'
                                        : 'Подтвердите пересчёт маршрута'
                                    : first
                                      ? undefinedSource
                                          ? 'Прибор маршрута не определён'
                                          : 'Маршрут создан для другого прибора'
                                      : 'Открытие маршрута'}
                        </DialogTitle>
                        <DialogDescription>
                            {editor.applying
                                ? 'Ожидаем завершения операции и проверяем результат. Повторная запись заблокирована.'
                                : editor.recovery
                                  ? 'Результат операции не подтверждён. Повторная запись заблокирована до проверки результата.'
                                  : emptyPlan
                                    ? `Существующий пустой маршрут будет связан с прибором ${current}.`
                                    : conversionPlan
                                      ? `Прибор после пересчёта — ${current}. Было функций ${conversionPlan.sourceItemCount}, останется ${conversionPlan.plannedItemCount}. Удаляется функций ${conversionPlan.removedItemIds.length}.`
                                      : first
                                        ? `Текущий анализатор — ${current}. Прибор маршрута — ${saved}.${canStart ? ' Преобразовать маршрут под текущий анализатор?' : ''}`
                                        : 'Маршрут откроется с настройками его прибора.'}
                        </DialogDescription>
                    </DialogHeader>
                    {first &&
                        !plan &&
                        !checking &&
                        !route.items.length &&
                        target === 21 &&
                        route.raw.deviceExtension?.kind === 'STD3300' && (
                            <p className="text-ink-muted text-sm">
                                В маршруте останутся настройки СТД-3300. После смены прибора маршрут
                                будет доступен только для просмотра.
                            </p>
                        )}
                    {conversionPlan && (
                        <RouteConversionDetails route={route} plan={conversionPlan} />
                    )}
                    {emptyPlan?.targetDeviceTypeCode === 18 && !route.raw.deviceExtension && (
                        <p className="text-ink-muted text-sm">
                            Маршрут будет связан с СТД-3300. Редактирование функций станет доступно,
                            когда появятся настройки СТД-3300.
                        </p>
                    )}
                    {emptyPlan?.targetDeviceTypeCode === 21 &&
                        route.raw.deviceExtension?.kind === 'STD3300' && (
                            <p className="text-ink-muted text-sm">
                                Сменится только прибор в заголовке. Настройки СТД-3300 сохранятся.
                                После смены прибора маршрут будет доступен только для просмотра.
                            </p>
                        )}
                    {plan && (
                        <p className="text-sm">
                            Изменения будут сохранены в выбранном маршруте после подтверждения.
                        </p>
                    )}
                    {first &&
                        !plan &&
                        !checking &&
                        !route.items.length &&
                        route.raw.deviceSnapshot && (
                            <p className="text-ink-muted text-sm">
                                Пересчёт маршрута с приборным снимком пока недоступен.
                            </p>
                        )}
                    <DialogFooter>
                        {editor.applying ? null : editor.recovery ? (
                            <Button disabled={editor.busy} onClick={() => void editor.finish(true)}>
                                Проверить сохранение
                            </Button>
                        ) : plan ? (
                            <>
                                <Button
                                    variant="outline"
                                    disabled={editor.busy}
                                    onClick={editor.cancel}
                                >
                                    Отмена
                                </Button>
                                <Button
                                    disabled={editor.busy || !canStart}
                                    onClick={() => void editor.finish()}
                                >
                                    {emptyPlan ? 'Сменить прибор маршрута' : 'Пересчитать маршрут'}
                                </Button>
                            </>
                        ) : canStart ? (
                            <>
                                <Button
                                    variant="outline"
                                    disabled={editor.busy}
                                    onClick={openWithoutConversion}
                                >
                                    Нет
                                </Button>
                                <Button
                                    disabled={editor.busy}
                                    onClick={() => target && void editor.preview(target)}
                                >
                                    {editor.busy ? 'Получаем предпросмотр…' : 'Да'}
                                </Button>
                            </>
                        ) : (
                            <Button
                                disabled={editor.busy || page.unavailable}
                                onClick={() => {
                                    openWithoutConversion()
                                    if (step === 'keep-route') onOpenRoute?.()
                                }}
                            >
                                {first ? 'Продолжить' : 'Открыть маршрут'}
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {active && (
                <RouteNavigationGuard blocker={page.routeNavigation.blocker} saving={editor.busy} />
            )}
        </>
    )
}
