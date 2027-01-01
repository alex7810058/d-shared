import {useIsMutating} from '@tanstack/react-query'
import {X} from 'lucide-react'
import {useState} from 'react'
import {Controller, useFormContext} from 'react-hook-form'

import type {CatalogItem} from '@/entities/catalog'
import {RepairWorkForm, type RepairWorkCreation} from '@/features/repair-work-editor'
import {queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogTitle, DialogTrigger} from '@/shared/ui/dialog'
import {Table, TableBody, TableCell, TableRow} from '@/shared/ui/table'

import type {DefectRuleFields} from '../model/defect-rule'
import {findRepairWorksByCode, repairWorkLabel} from '../utils/utils'
import {AvailableCatalogItems} from './AvailableCatalogItems'
import {RemoveButton} from './RuleComposition'

const tablePair =
    'grid max-w-208 items-start gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))]'

export function RuleRepairTables({
    repairs,
    creation,
    blocked,
}: {
    repairs: CatalogItem[]
    creation?: RepairWorkCreation
    blocked: boolean
}) {
    const {control} = useFormContext<DefectRuleFields>()
    const catalog = repairs.filter((row) => row.ciid)

    return (
        <Controller
            control={control}
            name="repairJobIds"
            render={({field}) => {
                const assigned = field.value.flatMap((code) => {
                    const matches = findRepairWorksByCode(repairs, code)
                    return (matches.length ? matches : [undefined]).map((work) => ({code, work}))
                })
                const available = catalog.filter(
                    ({id}) => !assigned.some(({work}) => work?.id === id),
                )

                return (
                    <div className={tablePair}>
                        <div className="flex max-h-125 min-w-0 flex-col overflow-hidden rounded-md border">
                            <div className="bg-blue-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
                                <h5 className="text-sm font-semibold">Назначенные работы</h5>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    aria-label="Убрать все назначенные работы"
                                    title="Убрать все назначенные работы"
                                    disabled={blocked || field.value.length === 0}
                                    onClick={() => field.onChange([])}
                                >
                                    <X aria-hidden="true" />
                                    Убрать все
                                </Button>
                            </div>
                            <Table
                                aria-label="Назначенные ремонтные работы"
                                containerClassName="min-h-0 overflow-auto"
                            >
                                <TableBody>
                                    {assigned.map(({code, work}) => (
                                        <TableRow
                                            key={code + ':' + work?.id}
                                            className="hover:bg-accent-10"
                                        >
                                            <TableCell className="whitespace-normal">
                                                {work ? repairWorkLabel(work) : code}
                                            </TableCell>
                                            <TableCell className="w-px py-1">
                                                <RemoveButton
                                                    name={work?.name ?? code}
                                                    onClick={() =>
                                                        field.onChange(
                                                            field.value.filter((id) => id !== code),
                                                        )
                                                    }
                                                />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {field.value.length === 0 && (
                                        <TableRow>
                                            <TableCell
                                                colSpan={2}
                                                className="text-muted-foreground"
                                            >
                                                Нет назначенных работ
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                        <AvailableCatalogItems
                            label="Справочник ремонтных работ"
                            searchPlaceholder="Поиск по коду или названию"
                            items={available.map((work) => ({
                                id: work.id,
                                name: repairWorkLabel(work),
                            }))}
                            action={(clearSearch) => (
                                <CreateRuleRepairWork
                                    creation={creation}
                                    blocked={blocked}
                                    onCreated={clearSearch}
                                />
                            )}
                            onAdd={(id) => {
                                const code = available.find((work) => work.id === id)?.ciid
                                if (code) field.onChange([...field.value, code])
                            }}
                        />
                    </div>
                )
            }}
        />
    )
}

function CreateRuleRepairWork({
    creation,
    blocked,
    onCreated,
}: {
    creation?: RepairWorkCreation
    blocked: boolean
    onCreated: () => void
}) {
    const [draft, setDraft] = useState<RepairWorkCreation>()
    const saving = useIsMutating({mutationKey: queryKeys.catalogs.saveRepairWork}) > 0
    const activeCreation = creation?.root.id === draft?.root.id ? creation : undefined
    if (!creation && !draft) return null
    return (
        <Dialog
            open={draft !== undefined}
            onOpenChange={(value) => {
                if (!saving) setDraft(value ? creation : undefined)
            }}
        >
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Создать ремонтную работу"
                    title="Создать ремонтную работу"
                    disabled={!creation || blocked || saving}
                >
                    Создать ремонтную работу
                </Button>
            </DialogTrigger>
            <DialogContent
                className="font-catalogs sm:max-w-3xl"
                showCloseButton={!saving}
                aria-describedby={undefined}
            >
                <DialogTitle>Новая ремонтная работа</DialogTitle>
                {draft && (
                    <RepairWorkForm
                        entry={activeCreation ?? draft}
                        inDialog
                        saveUnavailable={blocked || !activeCreation}
                        onCancel={() => setDraft(undefined)}
                        onSaved={() => {
                            onCreated()
                            setDraft(undefined)
                        }}
                    />
                )}
            </DialogContent>
        </Dialog>
    )
}
