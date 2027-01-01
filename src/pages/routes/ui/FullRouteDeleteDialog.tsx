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

import type {useFullRouteDelete} from '../hooks/useFullRouteDelete'
import type {RouteNavigation} from '../hooks/useRouteProtection'
import {manualRouteDevices, std3300RouteDeviceCode} from '../model/creation'
import {RouteNavigationGuard} from './RouteNavigationGuard'

const deviceNames: Record<number, string> = {
    [manualRouteDevices.FALCON.code]: manualRouteDevices.FALCON.label,
    [manualRouteDevices.STD510.code]: manualRouteDevices.STD510.label,
    21: 'СТД-500',
    [std3300RouteDeviceCode]: 'СТД-3300',
}

/** Показывает состав серверного удаления и управление проверкой результата. */
export function FullRouteDeleteDialog({
    editor,
    navigation,
    routeTypeName,
}: {
    editor: ReturnType<typeof useFullRouteDelete>
    navigation: RouteNavigation
    routeTypeName?: string
}) {
    const {plan, busy, recovery} = editor
    return (
        <>
            {!!recovery && (
                <div className="mx-4 mt-3">
                    <DataState
                        tone="partial"
                        title="Результат удаления маршрута ещё не подтверждён"
                        action={
                            <Button
                                variant="outline"
                                disabled={busy}
                                onClick={() => void editor.verify()}
                            >
                                Проверить удаление
                            </Button>
                        }
                    >
                        {recovery.deletionMode === 'logical-tombstone-preserve-history' &&
                            'Результат удаления подтверждён не полностью. Обратитесь к администратору.'}
                    </DataState>
                </div>
            )}
            <Dialog open={!!plan} onOpenChange={(open) => !open && !busy && editor.cancel()}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Удаление маршрута</DialogTitle>
                        <DialogDescription>
                            {plan?.canDelete
                                ? plan.deletionMode === 'logical-tombstone-preserve-history'
                                    ? 'Маршрут исчезнет из списка. Его функции, привязки и диагностические связи сохранятся для истории.'
                                    : 'После подтверждения выбранный маршрут будет удалён целиком.'
                                : 'Маршрут используется в диагностике. Удаление заблокировано.'}
                        </DialogDescription>
                    </DialogHeader>
                    {plan && (
                        <div className="max-h-[50vh] space-y-1 overflow-y-auto text-sm break-words">
                            <p>
                                Маршрут {plan.routeName || 'без названия'} (№{plan.measureRouteId})
                            </p>
                            <p>
                                Вид: <span>{routeTypeName || '№' + plan.routeTypeId}</span>
                            </p>
                            <p>
                                Анализатор:{' '}
                                {deviceNames[plan.targetDeviceTypeCode ?? 0] ?? 'Не определён'}
                            </p>
                            <p>Функции: {plan.itemCount}</p>
                            <p>Привязки: {plan.bindingCount}</p>
                            {plan.diagnosisRouteReferences.length > 0 && (
                                <p>
                                    Диагностические маршруты:{' '}
                                    {plan.diagnosisRouteReferences.join(', ')}
                                </p>
                            )}
                            {plan.diagnosisRouteItemReferences.length > 0 && (
                                <p>
                                    Диагностические функции:{' '}
                                    {plan.diagnosisRouteItemReferences.join(', ')}
                                </p>
                            )}
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" disabled={busy} onClick={editor.cancel}>
                            {plan?.canDelete ? 'Отмена' : 'Закрыть'}
                        </Button>
                        {plan?.canDelete && (
                            <Button
                                variant="destructive"
                                disabled={busy}
                                onClick={() => void editor.confirm()}
                            >
                                Удалить маршрут
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {editor.active && <RouteNavigationGuard blocker={navigation.blocker} saving={busy} />}
        </>
    )
}
