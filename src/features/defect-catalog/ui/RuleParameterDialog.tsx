import {Plus, Search} from 'lucide-react'
import {memo, useState} from 'react'
import {Controller} from 'react-hook-form'

import {DiagnosticParameterFilters} from '@/features/catalog-tree'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'
import {ScrollableTable, TableBody, TableCell, TableRow} from '@/shared/ui/table'

import {
    useRuleParameterPicker,
    type RuleParameterPickerProps,
} from '../hooks/useRuleParameterPicker'
import {ruleSupportMax, ruleTargetMax} from '../model/defect-rule'

/** Открывает справочник для одной группы и передаёт в черновик весь подтверждённый выбор. */
export function RuleParameterDialog({
    groupNumber,
    firstOrdinal,
    parameters,
    blocked,
    onAdd,
}: RuleParameterPickerProps & {groupNumber: number}) {
    const [open, setOpen] = useState(false)
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="in-catalogs:catalog-action-outline"
                    aria-label="Добавить параметры"
                    title={`Добавить параметры в группу ${groupNumber}`}
                    disabled={blocked}
                >
                    <Plus aria-hidden="true" />
                    Добавить параметры
                </Button>
            </DialogTrigger>
            <DialogContent className="font-catalogs flex max-h-[90dvh] flex-col overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Справочник параметров</DialogTitle>
                    <DialogDescription>Группа {groupNumber}</DialogDescription>
                </DialogHeader>
                <ParameterPicker
                    firstOrdinal={firstOrdinal}
                    parameters={parameters}
                    blocked={blocked || !open}
                    onAdd={(rows) => {
                        onAdd(rows)
                        setOpen(false)
                    }}
                />
            </DialogContent>
        </Dialog>
    )
}

function ParameterPicker(props: RuleParameterPickerProps) {
    const {
        search,
        setSearch,
        filters,
        matches,
        selected,
        toggle,
        emptyText,
        canReset,
        resetFilters,
        register,
        control,
        errors,
        add,
    } = useRuleParameterPicker(props)
    return (
        <>
            <div className="space-y-2">
                <div className="relative">
                    <Search
                        aria-hidden="true"
                        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                    />
                    <Input
                        type="search"
                        aria-label="Поиск по названию"
                        placeholder="Поиск по названию"
                        className="h-8 pl-9 text-sm"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </div>
                <DiagnosticParameterFilters
                    filters={filters}
                    canReset={canReset}
                    onReset={resetFilters}
                />
            </div>
            <ScrollableTable
                aria-label="Справочник параметров"
                containerClassName="bg-background h-80 min-h-24 rounded-md border"
            >
                <TableBody>
                    {matches.map(({id, name}) => (
                        <ParameterRow
                            key={id}
                            id={id}
                            name={name}
                            checked={selected.has(id)}
                            toggle={toggle}
                        />
                    ))}
                    {matches.length === 0 && (
                        <TableRow>
                            <TableCell className="text-muted-foreground px-3 py-4">
                                {emptyText}
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </ScrollableTable>
            <div className="flex flex-wrap items-center gap-4">
                <Label>
                    Опора
                    <Input
                        type="number"
                        min={1}
                        max={ruleSupportMax}
                        className="h-8 w-18"
                        aria-invalid={!!errors.support}
                        {...register('support', {valueAsNumber: true})}
                    />
                </Label>
                <Label>
                    Элемент
                    <Input
                        type="number"
                        min={1}
                        max={ruleTargetMax}
                        className="h-8 w-18"
                        aria-invalid={!!errors.element}
                        {...register('element', {valueAsNumber: true})}
                    />
                </Label>
                <Label>
                    <Controller
                        control={control}
                        name="negated"
                        render={({field}) => (
                            <Checkbox
                                checked={field.value}
                                onCheckedChange={(checked) => field.onChange(checked === true)}
                            />
                        )}
                    />
                    NOT
                </Label>
            </div>
            <DialogFooter className="items-center border-t pt-4">
                <output className="text-sm sm:mr-auto">Выбрано: {selected.size}</output>
                <DialogClose asChild>
                    <Button type="button" variant="outline">
                        Отмена
                    </Button>
                </DialogClose>
                <Button type="button" disabled={props.blocked || !selected.size} onClick={add}>
                    Добавить ({selected.size})
                </Button>
            </DialogFooter>
        </>
    )
}

const ParameterRow = memo(function ParameterRow({
    id,
    name,
    checked,
    toggle,
}: {
    id: number
    name: string
    checked: boolean
    toggle: (id: number, checked: boolean) => void
}) {
    return (
        <TableRow data-state={checked ? 'selected' : undefined}>
            <TableCell className="p-0">
                <Label className="cursor-pointer px-3 py-2 leading-5 font-normal wrap-anywhere whitespace-normal">
                    <Checkbox
                        checked={checked}
                        onCheckedChange={(value) => toggle(id, value === true)}
                    />
                    {name}
                </Label>
            </TableCell>
        </TableRow>
    )
})
