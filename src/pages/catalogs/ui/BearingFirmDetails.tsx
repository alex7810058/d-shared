import {Plus} from 'lucide-react'
import {useId} from 'react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'
import {EditorHeader} from '@/shared/ui/editor-header'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'
import {ScrollPanel} from '@/shared/ui/scroll-area'

import {useFirmBearingTypeForm} from '../hooks/useFirmBearingTypeForm'

export function BearingFirmDetails({
    firmName,
    firmId,
    types,
    catalogId,
    total,
    filtered,
}: {
    firmName: string
    firmId: number
    types: {id: number; name: string}[]
    catalogId: number
    total: number | null
    filtered: number
}) {
    const headingId = useId()
    const nameId = useId()
    const form = useFirmBearingTypeForm(
        catalogId,
        firmId,
        types.map(({name}) => name),
    )
    const count = total === null ? 'Пока недоступно' : filtered

    return (
        <section
            aria-label="Свойства записи справочника"
            className="flex h-full min-h-0 flex-col gap-4 p-4"
        >
            <EditorHeader title={firmName} />
            <ScrollPanel>
                <div className="catalog-fields space-y-4">
                    <dl className="catalog-field-row">
                        <dt className="font-semibold">Подшипников этой фирмы</dt>
                        <dd className="catalog-field w-fit border text-center tabular-nums">
                            {count}
                        </dd>
                    </dl>
                    <section aria-labelledby={headingId} className="flex flex-col gap-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <h3 id={headingId} className="font-semibold">
                                Виды подшипников
                            </h3>
                            <Dialog open={form.open} onOpenChange={form.changeOpen}>
                                <DialogTrigger asChild>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="catalog-action-outline"
                                        aria-label="Добавить вид"
                                        title="Добавить вид"
                                        disabled={total === null}
                                    >
                                        <Plus />
                                        Добавить вид
                                    </Button>
                                </DialogTrigger>
                                <DialogContent
                                    aria-describedby={undefined}
                                    showCloseButton={!form.pending}
                                    className="sm:max-w-sm"
                                >
                                    <DialogHeader>
                                        <DialogTitle>Добавить вид</DialogTitle>
                                    </DialogHeader>
                                    <form className="flex flex-col gap-4" onSubmit={form.submit}>
                                        <div className="flex flex-col gap-2">
                                            <Label htmlFor={nameId}>Название</Label>
                                            <Input
                                                id={nameId}
                                                {...form.nameField}
                                                disabled={form.pending}
                                            />
                                        </div>
                                        <DialogFooter>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={form.pending}
                                                onClick={() => form.changeOpen(false)}
                                            >
                                                Отмена
                                            </Button>
                                            <Button
                                                type="submit"
                                                disabled={form.pending || !form.canSave}
                                            >
                                                Сохранить
                                            </Button>
                                        </DialogFooter>
                                    </form>
                                </DialogContent>
                            </Dialog>
                        </div>
                        {types.length ? (
                            <ul className="grid list-disc gap-x-6 gap-y-1 pl-5 sm:grid-cols-2">
                                {types.map(({id, name}) => (
                                    <li key={id} className="min-w-0 wrap-anywhere">
                                        {name}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p>
                                {total === null
                                    ? 'Список видов пока недоступен.'
                                    : 'Виды не добавлены.'}
                            </p>
                        )}
                    </section>
                </div>
            </ScrollPanel>
        </section>
    )
}
