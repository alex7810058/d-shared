import {zodResolver} from '@hookform/resolvers/zod'
import {useContext} from 'react'
import {useForm} from 'react-hook-form'
import {z} from 'zod'

import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogTitle, DialogFooter} from '@/shared/ui/dialog'
import {Textarea} from '@/shared/ui/textarea'

import {SchemeActionsContext} from '../model/scheme-actions'

const schema = z.object({text: z.string()})
export function SchemeTextDialog({
    item,
    close,
}: {
    item: {id: string; text: string}
    close: () => void
}) {
    const actions = useContext(SchemeActionsContext)
    const {register, handleSubmit} = useForm<z.infer<typeof schema>>({
        resolver: zodResolver(schema),
        defaultValues: {text: item.text},
    })
    if (!actions) return null
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !actions.saving) close()
            }}
        >
            <DialogContent aria-describedby={undefined} showCloseButton={!actions.saving}>
                <DialogTitle>Текст на схеме</DialogTitle>
                <form
                    className="space-y-4"
                    onSubmit={handleSubmit(async ({text}) => {
                        if (
                            text === item.text ||
                            (await actions.saveAnnotation({kind: 'text', id: item.id, text}))
                        )
                            close()
                    })}
                >
                    <Textarea aria-label="Текст" {...register('text')} disabled={actions.saving} />
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={close}
                            disabled={actions.saving}
                        >
                            Отмена
                        </Button>
                        <Button type="submit" disabled={actions.saving}>
                            ОК
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
