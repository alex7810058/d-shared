import {X} from 'lucide-react'
import {useId} from 'react'
import {Controller, useFieldArray, useFormContext} from 'react-hook-form'

import type {CatalogItem} from '@/entities/catalog'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Input} from '@/shared/ui/input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'
import {
    ScrollableTable,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/shared/ui/table'

import {ruleSupportMax, ruleTargetMax, type DefectRuleFields} from '../model/defect-rule'
import {nextDraftOrdinal} from '../utils/utils'
import {RuleParameterDialog} from './RuleParameterDialog'
import {RuleRemovalDialog} from './RuleRemovalDialog'

export function RuleGroupTables({
    parameters,
    groupIndex,
    savedLocators,
    title,
    onRemoveGroup,
    blocked,
}: {
    parameters: CatalogItem[] | undefined
    groupIndex: number
    savedLocators?: DefectRuleFields['associations'][number]['locators']
    title: string
    onRemoveGroup?: () => void
    blocked: boolean
}) {
    const heading = useId()
    const {control} = useFormContext<DefectRuleFields>()
    const {fields, append, remove} = useFieldArray({
        control,
        name: `associations.${groupIndex}.locators`,
    })
    return (
        <section aria-labelledby={heading} className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <h4 id={heading} className="text-lg font-semibold">
                    {title}
                </h4>
                <Controller
                    control={control}
                    name={`associations.${groupIndex}.relationCode`}
                    render={({field}) => (
                        <Select
                            value={String(field.value)}
                            onValueChange={(value) => field.onChange(Number(value))}
                        >
                            <SelectTrigger
                                aria-label="Логическое отношение в группе"
                                className="h-8 w-auto"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="0">И</SelectItem>
                                <SelectItem value="1">ИЛИ</SelectItem>
                                <SelectItem value="2">Исключающее ИЛИ</SelectItem>
                            </SelectContent>
                        </Select>
                    )}
                />
                {parameters && (
                    <RuleParameterDialog
                        groupNumber={groupIndex + 1}
                        parameters={parameters}
                        blocked={blocked}
                        firstOrdinal={nextDraftOrdinal(savedLocators, fields)}
                        onAdd={(rows) => append(rows, {shouldFocus: false})}
                    />
                )}
                {onRemoveGroup && (
                    <RuleRemovalDialog
                        title={`Удалить группу ${groupIndex + 1}?`}
                        description="Группа и все её параметры будут убраны из правила. Чтобы применить изменения, сохраните правило."
                        blocked={blocked}
                        onConfirm={onRemoveGroup}
                    >
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Удалить группу ${groupIndex + 1}`}
                            title="Удалить группу"
                            disabled={blocked}
                        >
                            <X aria-hidden="true" />
                        </Button>
                    </RuleRemovalDialog>
                )}
            </div>
            <div className="flex max-h-125 min-w-0 flex-col overflow-hidden rounded-md border">
                <h5 className="bg-blue-10 shrink-0 border-b px-3 py-2 text-sm font-semibold">
                    В группе
                </h5>
                <ScrollableTable aria-label="Параметры в группе">
                    <TableHeader className="bg-background sticky top-0 [&_th]:h-8">
                        <TableRow>
                            <TableHead>Параметр</TableHead>
                            <TableHead className="text-center">Опора</TableHead>
                            <TableHead className="text-center">Элемент</TableHead>
                            <TableHead className="text-center">Not</TableHead>
                            <TableHead className="text-center">Активен</TableHead>
                            <TableHead>
                                <span className="sr-only">Действия</span>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {fields.map((parameter, index) => (
                            <TableRow key={parameter.id} className="hover:bg-accent-10">
                                <TableCell className="min-w-24 wrap-anywhere whitespace-normal">
                                    {parameter.referenceParameterName}
                                </TableCell>
                                <LocatorNumber
                                    name={`associations.${groupIndex}.locators.${index}.logicalFulcrumIndex`}
                                    label={`Опора: ${parameter.referenceParameterName}`}
                                    max={ruleSupportMax}
                                />
                                <LocatorNumber
                                    name={`associations.${groupIndex}.locators.${index}.targetNumber`}
                                    label={`Элемент: ${parameter.referenceParameterName}`}
                                    max={ruleTargetMax}
                                />
                                {(['negated', 'enabled'] as const).map((flag) => (
                                    <TableCell
                                        key={flag}
                                        className="text-center has-[[role=checkbox]]:pr-2"
                                    >
                                        <Controller
                                            control={control}
                                            name={`associations.${groupIndex}.locators.${index}.${flag}`}
                                            render={({field}) => (
                                                <Checkbox
                                                    aria-label={`${flag === 'enabled' ? 'Активен' : 'Отрицание'}: ${parameter.referenceParameterName}`}
                                                    checked={field.value}
                                                    onCheckedChange={(checked) =>
                                                        field.onChange(checked === true)
                                                    }
                                                />
                                            )}
                                        />
                                    </TableCell>
                                ))}
                                <TableCell className="w-px py-1">
                                    <RuleRemovalDialog
                                        title={`Удалить параметр из группы ${groupIndex + 1}?`}
                                        description={`Строка ${index + 1} «${parameter.referenceParameterName}» будет убрана из группы. Параметр останется в справочнике.`}
                                        blocked={blocked}
                                        onConfirm={() => remove(index)}
                                    >
                                        <RemoveButton name={parameter.referenceParameterName} />
                                    </RuleRemovalDialog>
                                </TableCell>
                            </TableRow>
                        ))}
                        {fields.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={6} className="text-muted-foreground">
                                    В группе нет параметров
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </ScrollableTable>
            </div>
        </section>
    )
}

function LocatorNumber({
    name,
    label,
    max,
}: {
    name: `associations.${number}.locators.${number}.${'logicalFulcrumIndex' | 'targetNumber'}`
    label: string
    max: number
}) {
    const {control} = useFormContext<DefectRuleFields>()
    return (
        <TableCell className="text-center">
            <Controller
                control={control}
                name={name}
                render={({field, fieldState}) => (
                    <Input
                        ref={field.ref}
                        name={field.name}
                        type="number"
                        min={1}
                        max={max}
                        aria-label={label}
                        aria-invalid={fieldState.invalid}
                        className="mx-auto h-8 w-16 px-1 text-center"
                        value={Number.isNaN(field.value) ? '' : field.value + 1}
                        onBlur={field.onBlur}
                        onChange={(event) => field.onChange(event.currentTarget.valueAsNumber - 1)}
                    />
                )}
            />
        </TableCell>
    )
}

/** Кнопка удаления строки из черновика правила или списка работ. */
export function RemoveButton({
    name,
    ...props
}: {name: string} & React.ComponentProps<typeof Button>) {
    return (
        <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="hover:bg-transparent"
            aria-label={`Убрать: ${name}`}
            title="Убрать"
            {...props}
        >
            <X aria-hidden="true" />
        </Button>
    )
}
