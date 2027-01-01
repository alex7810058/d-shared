import type {Blocker} from 'react-router'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

export function RouteNavigationGuard({
    blocker,
    saving,
    busy = saving,
    canSave,
    save,
    onDiscard,
}: {
    blocker: Blocker
    busy?: boolean
    saving: boolean
    canSave?: boolean
    save?: (transition: Extract<Blocker, {state: 'blocked'}>) => Promise<void>
    onDiscard?: () => void
}) {
    return (
        <Dialog
            open={blocker.state === 'blocked'}
            onOpenChange={(open) => {
                if (!open && !saving && blocker.state === 'blocked') blocker.reset()
            }}
        >
            <DialogContent className="w-[calc(100%-2rem)] sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>
                        {busy ? 'Операция ещё выполняется' : 'Есть несохранённые изменения'}
                    </DialogTitle>
                    <DialogDescription>
                        {busy
                            ? 'Дождитесь завершения операции и проверки результата.'
                            : 'При переходе без сохранения изменения будут потеряны.'}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="sm:flex-wrap">
                    <Button
                        variant="outline"
                        disabled={saving}
                        onClick={() => blocker.state === 'blocked' && blocker.reset()}
                    >
                        Остаться
                    </Button>
                    <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                            if (blocker.state !== 'blocked') return
                            onDiscard?.()
                            blocker.proceed()
                        }}
                    >
                        Перейти без сохранения
                    </Button>
                    {save && (
                        <Button
                            disabled={busy || !canSave}
                            onClick={() => blocker.state === 'blocked' && void save(blocker)}
                        >
                            Сохранить и перейти
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
