import {Fragment, useId} from 'react'
import {Controller} from 'react-hook-form'

import type {CatalogItem} from '@/entities/catalog'
import {EditorHeader, EditorActions} from '@/shared/ui/editor-header'
import {Input} from '@/shared/ui/input'
import {ScrollPanel} from '@/shared/ui/scroll-area'
import {Select, SelectTrigger, SelectValue, SelectItem, SelectContent} from '@/shared/ui/select'
import {Textarea} from '@/shared/ui/textarea'

import {useRepairWorkEditor} from '../hooks/useRepairWorkEditor'
import {useRepairWorkForm} from '../hooks/useRepairWorkForm'
import {repairWorkValues, type RepairWorkEntry} from '../model/repair-work'

type Props = {
    entry: RepairWorkEntry
    inDialog?: boolean
    saveUnavailable?: boolean
    onCancel?: () => void
    onSaved?: (item: CatalogItem) => void
}

export function RepairWorkForm({entry, inDialog, saveUnavailable, onCancel, onSaved}: Props) {
    const Body = inDialog ? Fragment : ScrollPanel
    const id = useId()
    const item = 'item' in entry ? entry.item : null
    const {original, register, control, handleSubmit, unchanged, reset} = useRepairWorkForm(
        entry,
        inDialog,
    )
    const {canEditCode, pending, submit} = useRepairWorkEditor(
        original ? {item: original} : entry,
        (saved) => {
            if (saved.id === item?.id) reset(repairWorkValues(saved))
            onSaved?.(saved)
        },
    )
    const saveDisabled = pending || saveUnavailable || unchanged

    const actions = (
        <EditorActions
            cancelDisabled={pending || (unchanged && !inDialog)}
            onCancel={() => {
                reset()
                onCancel?.()
            }}
            submitDisabled={saveDisabled}
            submitLabel={pending ? 'Сохранение…' : 'Сохранить'}
        />
    )

    return (
        <form
            onSubmit={(event) => {
                // Событие из портала выбора всплывает в React до формы правила дефекта.
                if (inDialog) event.stopPropagation()
                void handleSubmit((draft) => {
                    if (!saveDisabled) submit(draft)
                })(event)
            }}
            noValidate
            aria-busy={pending}
            className={
                inDialog
                    ? 'flex w-full max-w-4xl flex-col gap-4'
                    : 'flex h-full min-h-0 flex-col gap-4'
            }
        >
            {!inDialog && (
                <EditorHeader title={item ? item.name : 'Новая ремонтная работа'}>
                    {actions}
                </EditorHeader>
            )}
            <Body>
                <fieldset disabled={pending} className="min-w-0">
                    <div className="catalog-fields flex flex-col gap-4">
                        <label htmlFor={`${id}-code`} className="catalog-field-row">
                            <span className="font-semibold">Код работы</span>
                            <Input
                                id={`${id}-code`}
                                className="catalog-field h-8"
                                readOnly={!!item && !canEditCode}
                                placeholder="Введите код"
                                {...register('code')}
                            />
                        </label>
                        <label htmlFor={`${id}-name`} className="catalog-field-row">
                            <span className="font-semibold">Название работы</span>
                            <Textarea
                                id={`${id}-name`}
                                rows={6}
                                placeholder="Введите название"
                                className="catalog-field field-sizing-fixed min-h-36 resize-y md:text-base"
                                {...register('name')}
                            />
                        </label>
                        <div className="catalog-field-row">
                            <label className="font-semibold" htmlFor={id + '-strength'}>
                                Сила дефекта
                            </label>
                            <Controller
                                name="strength"
                                control={control}
                                render={({field}) => (
                                    <Select
                                        value={field.value}
                                        onValueChange={field.onChange}
                                        disabled={pending}
                                    >
                                        <SelectTrigger
                                            id={id + '-strength'}
                                            className="catalog-field h-8 w-full"
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {['Всегда', 'Средний', 'Сильный'].map((value) => (
                                                <SelectItem key={value} value={value}>
                                                    {value}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                        </div>
                    </div>
                </fieldset>
            </Body>
            {inDialog && actions}
        </form>
    )
}
