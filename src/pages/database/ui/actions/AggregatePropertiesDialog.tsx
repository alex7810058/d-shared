import {useState} from 'react'
import {FormProvider, useWatch} from 'react-hook-form'
import type {z} from 'zod'

import {defaultHierarchy, useHierarchyNames} from '@/entities/application-settings'
import {MachineFields, keepMachineDialogOpen} from '@/entities/machine-properties'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {
    aggregatePropertiesSchema,
    useAggregateProperties,
    legacyTemplateId,
    useAggregateTemplate,
} from '../../hooks/useAggregateProperties'
import {useAggregatePropertiesForm} from '../../hooks/useAggregatePropertiesForm'
import {useAggregateEditorActivity} from '../../model/editor-activity'
import {AggregateEtalonUpdateDialog} from './AggregateEtalonUpdateDialog'
import {ConfigurationCheck} from './ConfigurationCheck'

type Data = z.infer<typeof aggregatePropertiesSchema>
function PropertiesForm({
    data,
    templateId,
    close,
    reload,
    busy,
    setBusy,
}: {
    data: Data
    templateId: string
    close: () => void
    reload: () => Promise<Data>
    busy: boolean
    setBusy: (busy: boolean) => void
}) {
    const activity = useAggregateEditorActivity()
    const [exchange, setExchange] = useState(false)
    const {form, save, uncertain, refresh, afterExchange} = useAggregatePropertiesForm(
        data,
        reload,
        close,
        setBusy,
    )
    const editorState = activity.etalonUpdates[data.id]
    const saveBlocked = busy || uncertain || activity.propertiesLocked
    const canApply =
        !saveBlocked &&
        !activity.protected &&
        !form.formState.isDirty &&
        (!editorState || editorState.status === 'ready')
    const masterShaftNo = useWatch({control: form.control, name: 'masterShaftNo'})
    return (
        <>
            <form onSubmit={saveBlocked ? (event) => event.preventDefault() : save} noValidate>
                <fieldset disabled={busy} className="grid min-w-0 gap-4">
                    <FormProvider {...form}>
                        <MachineFields
                            recordId={data.id}
                            reports={data.reportOptions}
                            counts={data.counts}
                            shafts={data.availableMasterShafts}
                        >
                            <label
                                htmlFor="aggregate-source"
                                className="grid items-center gap-2 sm:grid-cols-2 sm:gap-4"
                            >
                                Эталон
                                <Input id="aggregate-source" readOnly value={templateId} />
                            </label>
                        </MachineFields>
                    </FormProvider>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={!canApply}
                            onClick={() => setExchange(true)}
                        >
                            Обновление данных
                        </Button>
                        <ConfigurationCheck
                            id={data.id}
                            masterShaftNo={masterShaftNo}
                            properties={() => ({
                                name: form.getValues('name'),
                                unitid: form.getValues('unitid'),
                            })}
                        />
                    </div>
                    {uncertain && (
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void refresh()}
                        >
                            Перечитать сохранённые свойства
                        </Button>
                    )}
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" disabled={busy} onClick={close}>
                            Выйти
                        </Button>
                        <Button disabled={saveBlocked}>Сохранить</Button>
                    </div>
                </fieldset>
            </form>
            {exchange && (
                <AggregateEtalonUpdateDialog
                    id={data.id}
                    name={data.name}
                    unitid={data.unitid}
                    templateName={data.properties.templateName}
                    canApply={canApply}
                    refreshProperties={afterExchange}
                    close={() => setExchange(false)}
                />
            )}
        </>
    )
}
export function AggregatePropertiesDialog({id, close}: {id: number; close: () => void}) {
    const {unit} = useHierarchyNames()
    const [busy, setBusy] = useState(false)
    const query = useAggregateProperties(id)
    const source = query.data?.sourceEtalon
    // Старый API возвращает tcatalog только в полной записи агрегата.
    const fallback =
        query.isFetchedAfterMount && !!query.data && !source && query.data.tcatalog === undefined
    const template = useAggregateTemplate(id, fallback)
    const templateId = source
        ? String(source.etalonId)
        : fallback
          ? template.data
          : legacyTemplateId(query.data?.tcatalog)
    const reload = async () => {
        const result = await query.refetch()
        if (result.isError || !result.data) throw Error('Ошибка чтения')
        return result.data
    }
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !busy) close()
            }}
        >
            <DialogContent
                onEscapeKeyDown={keepMachineDialogOpen}
                showCloseButton={!busy}
                className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
            >
                <DialogTitle className="m-0">
                    {unit.trim() && unit !== defaultHierarchy.unit
                        ? `Свойства «${unit}»`
                        : 'Свойства агрегата'}
                </DialogTitle>
                <DialogDescription className="sr-only">
                    Изменение свойств агрегата.
                </DialogDescription>
                <ScrollArea
                    orientation="vertical"
                    className="min-h-0"
                    viewportClassName="max-h-[calc(100svh-6rem)]"
                    contentClassName="grid gap-4 p-6"
                >
                    {(!query.isFetchedAfterMount || (fallback && template.isPending)) && (
                        <output>Загрузка свойств…</output>
                    )}
                    {(query.isError || (fallback && template.isError)) && (
                        <div>
                            <p role="alert">
                                Не удалось загрузить свойства или версия контракта не
                                поддерживается.
                            </p>
                            <Button
                                onClick={() => {
                                    void reload().catch(() => {})
                                    if (fallback) void template.refetch()
                                }}
                            >
                                Повторить загрузку
                            </Button>
                        </div>
                    )}
                    {query.isFetchedAfterMount && query.data && templateId !== undefined && (
                        <PropertiesForm
                            key={id}
                            data={query.data}
                            templateId={templateId}
                            close={close}
                            reload={reload}
                            busy={busy}
                            setBusy={setBusy}
                        />
                    )}
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}
