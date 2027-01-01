import {Trash2} from 'lucide-react'
import {useId} from 'react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Textarea} from '@/shared/ui/textarea'

import type {useArchiveEditor} from '../hooks/useArchiveEditor'
import {labelDiagnosisRuns} from '../utils/label-diagnosis-runs'

export function DiagnosisArchiveEditor({
    editor,
    disabled = false,
}: {
    editor: ReturnType<typeof useArchiveEditor>
    disabled?: boolean
}) {
    const {selected, pending, form, missingId} = editor
    const activeId = useId()
    const commentId = useId()
    if (missingId !== null)
        return (
            <div className="bg-gray-5 space-y-2 px-4 py-3 text-sm">
                <output className="block">
                    Диагноз № {missingId} отсутствует в архиве. Скопируйте комментарий перед
                    отменой.
                </output>
                <Textarea
                    aria-label="Комментарий к диагнозу"
                    readOnly
                    value={form.getValues('comment')}
                />
            </div>
        )
    if (!selected) return null
    const time = labelDiagnosisRuns([selected])[0]!.label
    if (selected.isForecast)
        return (
            <div className="space-y-1 text-sm">
                <p>
                    {time} · № {selected.id}
                </p>
                <p className="wrap-anywhere whitespace-pre-wrap">{selected.comment}</p>
            </div>
        )
    return (
        <div className="border-gray-10 space-y-2 border-t pt-2">
            <div className="flex items-center justify-between gap-2">
                <label
                    htmlFor={activeId}
                    className="flex items-center gap-2 text-sm"
                    title="Использовать в трендах и прогнозах"
                >
                    <Checkbox
                        id={activeId}
                        checked={selected.active !== false}
                        disabled={disabled || pending}
                        onCheckedChange={(v) => void editor.setActive(selected, v === true)}
                    />
                    Активен
                </label>
                <time className="text-gray-70 ml-auto text-xs" dateTime={selected.date}>
                    {time} · № {selected.id}
                </time>
                <Button
                    size="icon"
                    variant="ghost"
                    title="Удалить диагноз"
                    aria-label="Удалить диагноз"
                    disabled={disabled || pending}
                    onClick={() => editor.setDeleting(true)}
                >
                    <Trash2 />
                </Button>
            </div>
            <label htmlFor={commentId} className="text-ink block space-y-1 text-sm font-medium">
                <span>Комментарий к диагнозу</span>
                <Textarea
                    id={commentId}
                    className="max-h-32 resize-none font-normal"
                    readOnly={disabled || pending}
                    {...form.register('comment')}
                />
            </label>
            <Dialog
                open={editor.deleting}
                onOpenChange={(v) => {
                    if (!pending) editor.setDeleting(v)
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Удалить диагноз из базы данных?</DialogTitle>
                        <DialogDescription>
                            Диагноз № {selected.id} за {time} будет удалён вместе с его
                            результатами. Измерения сохранятся.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            disabled={pending}
                            variant="outline"
                            onClick={() => editor.setDeleting(false)}
                        >
                            Отмена
                        </Button>
                        <Button
                            disabled={pending}
                            variant="destructive"
                            onClick={() => void editor.remove()}
                        >
                            Удалить
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
