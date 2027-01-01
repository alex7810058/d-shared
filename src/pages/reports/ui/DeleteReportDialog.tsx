import {useMutation} from '@tanstack/react-query'
import {toast} from 'sonner'

import {checkReportDeletion} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {getNatsErrorMessage, queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import {deleteReportTemplate, type ReportProfile} from '../api/report-catalog'
import {useReportCache} from '../hooks/useReportCache'

export function DeleteReportDialog({
    item,
    defaultId,
    close,
    deleted,
}: {
    item: ReportProfile
    defaultId: number
    close: () => void
    deleted: () => void
}) {
    const updateCatalog = useReportCache()
    const remove = useMutation({
        mutationKey: queryKeys.deleteReportTemplate,
        mutationFn: async (id: number) => {
            const userId = useSessionStore.getState().user?.id
            if (userId === undefined) throw new Error('Войдите в программу')
            checkReportDeletion(userId, id)
            return deleteReportTemplate(id)
        },
        retry: false,
        onSuccess: async ({id}) => {
            await updateCatalog(id)
            deleted()
            close()
        },
        onError: (error) => {
            toast.error('Не удалось удалить шаблон', {description: getNatsErrorMessage(error)})
            close()
        },
    })
    const blocked = item.id === defaultId
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !remove.isPending) close()
            }}
        >
            <DialogContent showCloseButton={!remove.isPending} className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{blocked ? 'Шаблон по умолчанию' : 'Удалить шаблон?'}</DialogTitle>
                    <DialogDescription className="text-foreground text-base wrap-anywhere">
                        {blocked
                            ? `Чтобы удалить «${item.name}», сначала выберите другой шаблон по умолчанию.`
                            : `«${item.name}» исчезнет из списка у всех операторов. Восстановить шаблон нельзя.`}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button disabled={remove.isPending} variant="outline" onClick={close}>
                        {blocked ? 'Закрыть' : 'Отмена'}
                    </Button>
                    {!blocked && (
                        <Button
                            disabled={remove.isPending}
                            variant="destructive"
                            onClick={() => remove.mutate(item.id)}
                        >
                            Удалить
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
