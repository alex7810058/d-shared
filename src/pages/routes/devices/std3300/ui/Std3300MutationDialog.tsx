import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import {directionLabel} from '../../../utils/utils'
import type {Std3300FunctionPlan} from '../model/std3300-edit'

/** Подтверждает замену штатной ветки или удаление последней ветки. */
export function Std3300MutationDialog({
    plan,
    busy,
    confirmationBlocked,
    cancel,
    confirm,
}: {
    plan: Std3300FunctionPlan | null
    busy: boolean
    confirmationBlocked: boolean
    cancel: () => void
    confirm: () => void
}) {
    if (!plan) return null
    const {command, removedItemIds} = plan
    const scope = command.action === 'replace-standard' ? command.scope : null
    const replacement = scope && scope.kind !== 'route' ? scope : null
    if (!replacement && !plan.routeRemovalOnEmpty) return null
    const history =
        'Маршрут исчезнет из списка. Связанные функции могут остаться в истории диагностики.'
    let title = 'Удаление маршрута'
    let description = history
    switch (command.action) {
        case 'replace-standard':
            if (replacement) {
                title =
                    replacement.kind === 'direction'
                        ? `На опоре ${replacement.fulcrumNo} есть маршрут для направления «${directionLabel(replacement.direction)}». Заменить?`
                        : `На опоре ${replacement.fulcrumNo} есть маршрут. Заменить?`
                description = 'Штатный набор будет записан после нажатия «Сохранить».'
            }
            break
        case 'delete-direction':
            title = 'Удалить маршрут направления?'
            description = `Будет удалено направление «${directionLabel(command.direction)}» опоры №${command.fulcrumNo}. Вместе с веткой будет удалён весь маршрут.`
            break
        case 'delete-fulcrum':
            title = 'Удалить маршрут опоры?'
            description = `Будет удалена опора №${command.fulcrumNo}. Вместе с веткой будет удалён весь маршрут.`
            break
        case 'clear':
            description += ' Остальные маршруты агрегата сохранятся.'
            break
        case 'delete':
            if (removedItemIds.length === 1)
                description = 'Это последняя функция. Вместе с ней будет удалён маршрут.'
            break
    }

    return (
        <Dialog open onOpenChange={(open) => !open && !busy && cancel()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="outline" disabled={busy} onClick={cancel}>
                        Отмена
                    </Button>
                    <Button
                        variant={replacement ? 'default' : 'destructive'}
                        disabled={confirmationBlocked}
                        onClick={confirm}
                    >
                        {replacement ? 'Заменить' : 'Удалить маршрут'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
