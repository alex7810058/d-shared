// Временно отключено по решению пользователя от 02.11.2026.
// Не подключать без согласования сценария исправления обозначения агрегата.
// См. docs/analysis/pages/routes/editing-std500.md.
/*
import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import {useIdentityRepair} from '../hooks/useIdentityRepair'
import type {MeasureRoute} from '../model/types'

export function IdentityRepair({
    route,
    disabled,
    onSaved,
}: {
    route: MeasureRoute
    disabled: boolean
    onSaved: (route: MeasureRoute) => void
}) {
    const repair = useIdentityRepair(route, onSaved)
    return (
        <div className="mx-6 mt-3">
            <Button
                variant="outline"
                size="sm"
                disabled={disabled || repair.busy || repair.locked}
                onClick={() => void repair.prepare()}
            >
                {repair.busy ? 'Проверка идентификатора…' : 'Исправить идентификатор'}
            </Button>
            {repair.message && <output className="mt-2 block text-sm">{repair.message}</output>}
            <Dialog
                open={!!repair.prepared}
                onOpenChange={(open) => {
                    if (!open && !repair.busy) repair.setPrepared(null)
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Исправить идентификатор маршрута?</DialogTitle>
                        <DialogDescription>
                            Изменятся только идентификаторы функций. Прибор не
                            перезаписывается; его привязка станет неактуальной.
                        </DialogDescription>
                    </DialogHeader>
                    {repair.prepared && (
                        <div className="text-sm">
                            <p>Было: {repair.prepared.previousIdentity}</p>
                            <p>Станет: {repair.prepared.authoritativeIdentity}</p>
                            <p>Функций: {repair.prepared.changedItems}</p>
                        </div>
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={repair.busy}
                            onClick={() => repair.setPrepared(null)}
                        >
                            Отмена
                        </Button>
                        <Button disabled={repair.busy} onClick={() => void repair.confirm()}>
                            Подтвердить исправление
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
*/
