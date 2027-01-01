import {zodResolver} from '@hookform/resolvers/zod'
import {Pencil, Plus, Trash2, Undo2, WandSparkles, Wrench} from 'lucide-react'
import {useContext} from 'react'
import {createPortal} from 'react-dom'
import {useForm} from 'react-hook-form'
import {z} from 'zod'

import {DataState} from '@/shared/ui/data-state'
import {TableRow, TableCell} from '@/shared/ui/table'
import {Textarea} from '@/shared/ui/textarea'

import {useOrderWorks} from '../hooks/useOrderWorks'
import {AutomaticSelection} from './AutomaticSelection'
import {Action, Grid, Window, OrderHeaderActions} from './OrderControls'
import {OrderPdf} from './OrderPdf'
import {RepairSelection, type EditorProps} from './RepairSelection'

export function Jobs({
    uid,
    runId,
    onEditingChange,
}: {
    uid: number
    runId: number
    onEditingChange: (editing: boolean) => void
}) {
    const actions = useContext(OrderHeaderActions)
    const {jobs, works, busy, dialog, save, open, close, undo} = useOrderWorks(
        uid,
        runId,
        onEditingChange,
    )
    if (jobs.isPending) return <DataState title="Загрузка работ" tone="loading" />
    if (jobs.isError && !jobs.data)
        return (
            <DataState
                title="Не удалось загрузить работы наряда"
                tone="error"
                action={
                    <Action tip="Повторить" onClick={() => void jobs.refetch()}>
                        Повторить
                    </Action>
                }
            />
        )
    const props = {original: dialog?.original ?? works, busy, save, close}
    return (
        <>
            <section className="overflow-hidden rounded-lg border">
                <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <h3 className="mr-auto flex items-center gap-2 text-lg font-medium">
                        <Wrench className="text-primary size-5" />
                        Ремонтные работы ({works.length})
                    </h3>
                    {busy && <output>Сохранение…</output>}
                    {undo && (
                        <Action
                            size="icon-sm"
                            tip="Отменить последнее изменение"
                            disabled={busy}
                            onClick={undo}
                        >
                            <Undo2 />
                        </Action>
                    )}
                    <Action
                        variant="outline"
                        tip="Сформировать автоматически"
                        disabled={busy}
                        onClick={() => open({kind: 'auto'})}
                    >
                        <WandSparkles />
                        Автоподбор
                    </Action>
                    <Action
                        variant="default"
                        tip="Добавить из справочника"
                        disabled={busy}
                        onClick={() => open({kind: 'add'})}
                    >
                        <Plus />
                        Добавить
                    </Action>
                </div>
                {jobs.isError && (
                    <DataState title="Не удалось обновить список работ" tone="partial" />
                )}
                {works.length ? (
                    <Grid scrollLabel="Ремонтные работы" head={['Код', 'Наименование работы', '']}>
                        {works.map((w, index) => (
                            <TableRow key={index}>
                                <TableCell className="text-muted-foreground w-32 align-top">
                                    {w.code}
                                </TableCell>
                                <TableCell className="wrap-anywhere whitespace-pre-line">
                                    {w.name}
                                </TableCell>
                                <TableCell className="w-24 py-1!">
                                    <div className="flex gap-1">
                                        <Action
                                            tip={'Изменить работу ' + w.code}
                                            className="hover:text-primary hover:bg-transparent"
                                            size="icon-sm"
                                            disabled={busy}
                                            onClick={() => open({kind: 'edit', index})}
                                        >
                                            <Pencil />
                                        </Action>
                                        <Action
                                            tip={'Удалить работу ' + w.code}
                                            className="hover:text-destructive hover:bg-transparent"
                                            size="icon-sm"
                                            disabled={busy}
                                            onClick={() => open({kind: 'delete', index})}
                                        >
                                            <Trash2 />
                                        </Action>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                    </Grid>
                ) : (
                    <DataState title="Добавьте работы из справочника или запустите автоподбор" />
                )}
            </section>
            {actions &&
                createPortal(
                    <OrderPdf
                        key={JSON.stringify(works)}
                        uid={uid}
                        runId={runId}
                        works={works}
                        disabled={busy}
                    />,
                    actions,
                )}
            {dialog?.kind === 'auto' && <AutomaticSelection {...props} uid={uid} runId={runId} />}
            {dialog?.kind === 'add' && (
                <Window
                    title="Ремонтные работы"
                    description="Отметьте работы для добавления в наряд. Совпадающие код и текст повторно не добавляются."
                    close={close}
                    busy={busy}
                >
                    <RepairSelection {...props} />
                </Window>
            )}
            {dialog?.kind === 'edit' && <Edit {...props} index={dialog.index} />}
            {dialog?.kind === 'delete' && (
                <Window
                    title="Удалить работу из наряда?"
                    description="В справочнике работа останется."
                    close={close}
                    busy={busy}
                >
                    <p className="wrap-anywhere">{dialog.original[dialog.index]?.name}</p>
                    <div className="flex justify-end gap-2">
                        <Action tip="Отмена" disabled={busy} onClick={close}>
                            Отмена
                        </Action>
                        <Action
                            variant="destructive"
                            tip="Удалить из наряда"
                            disabled={busy}
                            onClick={() =>
                                save(dialog.original.filter((_, i) => i !== dialog.index))
                            }
                        >
                            Удалить
                        </Action>
                    </div>
                </Window>
            )}
        </>
    )
}

const schema = z.object({name: z.string().trim().min(1, 'Введите наименование работы')})
function Edit({original, index, busy, save, close}: EditorProps & {index: number}) {
    const job = original[index]
    const {
        register,
        handleSubmit,
        formState: {errors},
    } = useForm({resolver: zodResolver(schema), defaultValues: {name: job?.name ?? ''}})
    return (
        <Window
            title={'Изменить работу ' + job?.code}
            description="Изменения относятся только к выбранному диагнозу. Справочник останется прежним."
            close={close}
            busy={busy}
        >
            <form
                onSubmit={handleSubmit(({name}) =>
                    save(original.map((j, i) => (i === index ? {...j, name} : j))),
                )}
            >
                <label htmlFor="order-job-name">
                    Наименование работы
                    <Textarea
                        id="order-job-name"
                        className="mt-2 mb-4 min-h-28"
                        disabled={busy}
                        {...register('name')}
                    />
                </label>
                {errors.name && (
                    <p role="alert" className="text-destructive">
                        {errors.name.message}
                    </p>
                )}
                <div className="flex justify-end gap-2">
                    <Action type="button" tip="Отмена" disabled={busy} onClick={close}>
                        Отмена
                    </Action>
                    <Action
                        type="submit"
                        variant="default"
                        tip="Сохранить изменения"
                        disabled={busy}
                    >
                        Сохранить
                    </Action>
                </div>
            </form>
        </Window>
    )
}
