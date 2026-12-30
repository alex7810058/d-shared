import {zodResolver} from '@hookform/resolvers/zod'
import {useQuery} from '@tanstack/react-query'
import {useContext, useState} from 'react'
import {FormProvider, useForm, useWatch} from 'react-hook-form'

import type {EtalonCard} from '@/entities/etalon'
import {
    MachineFields,
    ConfigurationCheck,
    keepMachineDialogOpen,
} from '@/entities/machine-properties'
import {queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {standardsRepository} from '../api/standards-repository'
import {StandardUpdateContext} from '../model/context'
import {
    standardFormSchema,
    standardValues,
    type StandardProperties,
} from '../model/standard-properties'

type Props = {
    create: boolean
    protectedDraft?: boolean
    data: EtalonCard | null
    busy: boolean
    uncertain: boolean
    error: string
    close: () => void
    reload?: () => void
    save: (data: StandardProperties, onNameError: (message: string) => void) => void
}

export function StandardPropertiesDialog({
    create,
    protectedDraft = false,
    data,
    busy,
    uncertain,
    error,
    close,
    reload,
    save,
}: Props) {
    const catalog = useQuery({
        queryKey: queryKeys.equipment.standards,
        queryFn: standardsRepository.getRecords,
        enabled: false,
    })
    const initial = standardValues(data)
    const shafts = data?.snapshot.availableMasterShafts
    initial.masterShaftNo ??= shafts?.find((s) => s.number !== null)?.number ?? null
    const form = useForm<StandardProperties>({
        defaultValues: initial,
        resolver: zodResolver(standardFormSchema(create, initial.unitid, shafts)),
    })
    const renderUpdate = useContext(StandardUpdateContext)
    const [exchange, setExchange] = useState(false)
    const cannotSave = busy || uncertain
    const masterShaftNo = useWatch({control: form.control, name: 'masterShaftNo'})
    const config = data?.snapshot.configuration
    const absent = data
        ? Object.entries({
              name: 'название',
              unitid: 'идентификатор',
              maxInspectIntervalDays: 'период осмотров',
              monitoring: 'мониторинг',
              reportId: 'шаблон протокола',
          })
              .filter(([key]) => data.snapshot.properties[key] == null)
              .map(([, label]) => label)
        : []
    const counts = data?.snapshot.counts ?? {
        blocks: config?.blocks.length ?? 0,
        shafts: config?.shafts.length ?? 0,
        fulcrums: config?.fulcrums.length ?? 0,
    }
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !busy && !exchange) close()
            }}
        >
            <DialogContent
                onEscapeKeyDown={keepMachineDialogOpen}
                className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
            >
                <DialogTitle className="m-0">
                    {create ? 'Создать эталон' : 'Свойства эталона'}
                </DialogTitle>
                <DialogDescription className="sr-only">Свойства типовой машины</DialogDescription>
                <ScrollArea
                    orientation="vertical"
                    className="min-h-0"
                    viewportClassName="max-h-[calc(100svh-6rem)]"
                    contentClassName="grid gap-4 p-6"
                >
                    {error && <p role="alert">{error}</p>}
                    {error && reload && (
                        <Button variant="outline" type="button" disabled={busy} onClick={reload}>
                            Перечитать сохранённые свойства
                        </Button>
                    )}
                    {!data && !create && busy && <output>Загрузка свойств…</output>}
                    {(create || data) && (
                        <form
                            noValidate
                            onSubmit={
                                cannotSave
                                    ? (event) => event.preventDefault()
                                    : form.handleSubmit((values) =>
                                          save(values, (message) =>
                                              form.setError('name', {type: 'server', message}),
                                          ),
                                      )
                            }
                            className="grid gap-4"
                        >
                            {absent.length > 0 && (
                                <p className="text-muted-foreground text-sm">
                                    В снимке отсутствуют данные ({absent.join(', ')}).
                                </p>
                            )}
                            <FormProvider {...form}>
                                <MachineFields
                                    standards={catalog.data?.records ?? []}
                                    recordId={data?.etalonId}
                                    reports={
                                        data?.snapshot.reportOptions ?? catalog.data?.reportOptions
                                    }
                                    counts={counts}
                                    shafts={shafts ?? []}
                                />
                            </FormProvider>
                            {data && (
                                <div className="flex flex-wrap gap-2">
                                    {!create && renderUpdate && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            disabled={
                                                busy ||
                                                uncertain ||
                                                protectedDraft ||
                                                form.formState.isDirty
                                            }
                                            onClick={() => setExchange(true)}
                                        >
                                            Обновление данных
                                        </Button>
                                    )}
                                    <ConfigurationCheck
                                        key={JSON.stringify([data.etalonId, data.revision])}
                                        properties={() => ({
                                            name: form.getValues('name'),
                                            unitid: form.getValues('unitid'),
                                        })}
                                        id={data.etalonId}
                                        standardRevision={data.revision}
                                        masterShaftNo={masterShaftNo}
                                    />
                                </div>
                            )}
                            <div className="flex justify-end gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={close}
                                >
                                    {create ? 'Отмена' : 'Выйти'}
                                </Button>
                                <Button disabled={cannotSave}>Сохранить</Button>
                            </div>
                        </form>
                    )}
                </ScrollArea>
            </DialogContent>
            {exchange && data && renderUpdate?.({etalon: data, close: () => setExchange(false)})}
        </Dialog>
    )
}
