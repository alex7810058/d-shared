import {useId} from 'react'
import {Controller, FormProvider} from 'react-hook-form'

import {MachineFields} from '@/entities/machine-properties'
import {EquipmentSelect} from '@/features/equipment-tree'
import {Button} from '@/shared/ui/button'
import {Label} from '@/shared/ui/label'

import {type CreationProps, useAggregateCreation} from '../../hooks/useAggregateCreation'
import {creationOptions} from '../../utils/aggregate-creation'

export function AggregateCreateForm(props: CreationProps) {
    const standardId = useId()
    const {form, catalog, card, choose, busy, blocked, submit, error} = useAggregateCreation(props)
    const source = card?.snapshot
    const config = source?.configuration
    const items = catalog.data?.items ?? []
    return (
        <form className="space-y-4" onSubmit={submit} noValidate>
            <fieldset disabled={busy} className="grid min-w-0 gap-4">
                <FormProvider {...form}>
                    <MachineFields
                        inheritName={!!card}
                        reports={source?.reportOptions ?? catalog.data?.reportOptions}
                        counts={
                            source?.counts ?? {
                                blocks: config?.blocks.length ?? 0,
                                shafts: config?.shafts.length ?? 0,
                                fulcrums: config?.fulcrums.length ?? 0,
                            }
                        }
                        shafts={source?.availableMasterShafts ?? []}
                    >
                        <div className="grid items-center gap-2 sm:grid-cols-2 sm:gap-4">
                            <Label htmlFor={standardId}>Эталон</Label>
                            {catalog.isPending ? (
                                <p>Загрузка эталонов…</p>
                            ) : catalog.isError ? (
                                <p role="alert">Не удалось загрузить эталоны.</p>
                            ) : (
                                <Controller
                                    control={form.control}
                                    name="standard"
                                    render={({field}) => (
                                        <EquipmentSelect
                                            disabled={busy}
                                            kind="etalon"
                                            id={standardId}
                                            value={field.value ? String(field.value.etalonId) : ''}
                                            onValueChange={(value) =>
                                                void choose(
                                                    items.find(
                                                        (item) => String(item.etalonId) === value,
                                                    ) ?? null,
                                                )
                                            }
                                            options={creationOptions(items)}
                                        />
                                    )}
                                />
                            )}
                        </div>
                    </MachineFields>
                </FormProvider>
            </fieldset>
            {error && <p role="alert">{error.message}</p>}
            <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={props.close} disabled={busy}>
                    Выйти
                </Button>
                <Button type="submit" disabled={blocked}>
                    Создать
                </Button>
            </div>
        </form>
    )
}
