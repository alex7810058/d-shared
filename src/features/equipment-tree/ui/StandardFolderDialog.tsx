import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'

import {useStandardFolder} from '../hooks/useStandardFolder'

export function StandardFolderDialog({
    parent,
    close,
    refresh,
}: {
    parent: string | null
    close: () => void
    refresh: (id: string) => void
}) {
    const {form, error, busy, submit} = useStandardFolder(parent, close, refresh)
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !busy) close()
            }}
        >
            <DialogContent>
                <DialogTitle>{parent === null ? 'Создать папку' : 'Создать подпапку'}</DialogTitle>
                <DialogDescription>
                    {parent === null
                        ? 'Папка появится на верхнем уровне дерева эталонов.'
                        : 'Подпапка появится в выбранной папке.'}
                </DialogDescription>
                <form className="grid gap-3" onSubmit={form.handleSubmit(submit)}>
                    <label htmlFor="standard-folder-name">Название папки</label>
                    <Input
                        id="standard-folder-name"
                        {...form.register('name', {required: true})}
                        required
                    />
                    {error && <p role="alert">{error}</p>}
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" disabled={busy} onClick={close}>
                            Отмена
                        </Button>
                        <Button type="submit" disabled={busy}>
                            Создать
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    )
}
