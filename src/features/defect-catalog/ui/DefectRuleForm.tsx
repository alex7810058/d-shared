import {zodResolver} from '@hookform/resolvers/zod'
import {Fragment, useEffect, useRef, type ReactNode} from 'react'
import {FormProvider, Controller, useFieldArray, useForm} from 'react-hook-form'
import {toast} from 'sonner'
import {z} from 'zod'

import type {useElementCatalog} from '@/features/catalog-tree'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'
import {EditorHeader, EditorActions} from '@/shared/ui/editor-header'
import {Label} from '@/shared/ui/label'
import {ScrollPanel} from '@/shared/ui/scroll-area'

import type {DefectRepairWorks} from '../hooks/useDefectRepairWorks'
import type {RuleChanges} from '../hooks/useDefectRuleEditor'
import {
    defectPropertiesSchema,
    type DefectProperties,
    type DefectPropertyDraft,
} from '../model/defect-properties'
import {
    associationsSchema,
    normalizeRuleAssociations,
    validateRulePositions,
    type DefectEditSection,
    type DefectRuleFields,
} from '../model/defect-rule'
import {nextDraftOrdinal} from '../utils/utils'
import {DefectPropertyFields} from './DefectPropertyFields'
import {RepairAssignments} from './RepairAssignments'
import {RuleGroupTables} from './RuleComposition'
import {RuleRepairTables} from './RuleRepairTables'

const ruleFormSchema = defectPropertiesSchema.partial().extend({
    disabled: z.boolean(),
    repairJobIds: z.array(z.string()),
    associations: associationsSchema,
})

export function DefectRuleForm({
    inCatalogs,
    before,
    section,
    defaults,
    properties,
    description,
    saveProperties,
    parameterCatalog,
    repairWorks,
    editDisabled,
    editGroups,
    pending,
    blockedReason,
    status,
    parameterPreview,
    close,
    save,
}: {
    inCatalogs?: boolean
    before?: ReactNode
    section: DefectEditSection
    defaults: DefectRuleFields
    properties?: DefectPropertyDraft
    description: ReactNode
    saveProperties: (values: DefectProperties) => Promise<void>
    parameterCatalog: ReturnType<typeof useElementCatalog>
    repairWorks: DefectRepairWorks
    editDisabled: boolean
    editGroups: boolean
    pending: boolean
    blockedReason?: string
    status: ReactNode
    parameterPreview: ReactNode
    close: () => void
    save: (changes: RuleChanges) => Promise<void>
}) {
    const form = useForm({
        defaultValues: {...defaults, ...properties?.values},
        resolver: zodResolver(ruleFormSchema),
    })
    const {
        control,
        handleSubmit,
        formState: {dirtyFields, isDirty},
    } = form
    const groups = useFieldArray({control, name: 'associations'})
    const editingRule = section === 'rule'
    const locked = pending || blockedReason !== undefined
    // Свойства и состав правила записываются разными методами с одной исходной версией.
    const editingProperties =
        !!properties &&
        !!(dirtyFields.name || dirtyFields.targetClassId || dirtyFields.targetNumber)
    const blocked = locked || editingProperties
    const parameterCatalogUnavailable = parameterCatalog.error && !parameterCatalog.items.length
    const availableParameters =
        parameterCatalog.loading || parameterCatalogUnavailable ? undefined : parameterCatalog.items
    const Body = inCatalogs ? ScrollPanel : Fragment
    const title = editingRule ? 'Редактирование правила' : 'Редактирование ремонтных работ'
    const submitLabel = editingRule ? 'Сохранить правило' : 'Сохранить работы'
    const fields = useRef<HTMLFieldSetElement>(null)
    const heading = useRef<HTMLHeadingElement>(null)
    useEffect(() => {
        heading.current?.focus()
        // В справочнике над формой работ может находиться длинное описание правила.
        if (inCatalogs && !editingRule) fields.current?.scrollIntoView?.({block: 'start'})
    }, [editingRule, inCatalogs])

    function addGroup() {
        const ordinal = nextDraftOrdinal(defaults.associations, groups.fields)
        groups.append({ordinal, relationCode: 0, locators: []}, {shouldFocus: false})
    }

    return (
        <FormProvider {...form}>
            <form
                aria-label={title}
                className={inCatalogs ? 'flex h-full min-h-0 flex-col gap-4' : 'space-y-4'}
                noValidate
                onSubmit={handleSubmit(
                    async (values) => {
                        if (locked) return
                        if (editingProperties) {
                            const {name, targetClassId, targetNumber} = values
                            if (
                                name !== undefined &&
                                targetClassId !== undefined &&
                                targetNumber !== undefined
                            )
                                await saveProperties({name, targetClassId, targetNumber})
                            return
                        }
                        const changes: RuleChanges = {}
                        if (editingRule && editDisabled && dirtyFields.disabled)
                            changes.disabled = values.disabled
                        if (!editingRule && dirtyFields.repairJobIds)
                            changes.repairJobIds = values.repairJobIds
                        if (editingRule && editGroups && dirtyFields.associations) {
                            const error = validateRulePositions(
                                values.associations,
                                defaults.associations,
                            )
                            if (error) {
                                toast.warning(error)
                                return
                            }
                            changes.associations = normalizeRuleAssociations(values.associations)
                        }
                        if (Object.keys(changes).length > 0) await save(changes)
                    },
                    (errors) => {
                        toast.warning(
                            errors.name?.message ??
                                (errors.targetNumber
                                    ? 'Введите целый номер цели от 1 до 32767.'
                                    : 'Проверьте номера опор и целевых элементов.'),
                        )
                    },
                )}
            >
                {inCatalogs ? (
                    <EditorHeader title={title} headingRef={heading}>
                        <EditorActions
                            cancelDisabled={pending}
                            onCancel={close}
                            submitDisabled={locked || !isDirty}
                            submitLabel={submitLabel}
                        />
                    </EditorHeader>
                ) : (
                    <div className="flex max-w-216 flex-wrap items-center justify-between gap-3 sm:ml-8">
                        <h3 ref={heading} tabIndex={-1} className="text-lg font-semibold">
                            {title}
                        </h3>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={pending}
                                onClick={close}
                            >
                                Отмена
                            </Button>
                            <Button type="submit" disabled={locked || !isDirty}>
                                {submitLabel}
                            </Button>
                        </div>
                    </div>
                )}
                <Body>
                    <div className="space-y-4">
                        {before}
                        {blockedReason && <output>{blockedReason}</output>}
                        {properties && (
                            <div className="catalog-fields space-y-3">
                                <DefectPropertyFields
                                    targets={properties.targets}
                                    pending={
                                        locked ||
                                        !!dirtyFields.disabled ||
                                        !!dirtyFields.associations
                                    }
                                />
                                {description}
                            </div>
                        )}
                        <fieldset ref={fields} disabled={blocked} className="min-w-0 space-y-4">
                            {editingRule ? (
                                <>
                                    {editDisabled ? (
                                        <Controller
                                            control={control}
                                            name="disabled"
                                            render={({field}) => (
                                                <Label className="sm:pl-8">
                                                    <Checkbox
                                                        checked={!field.value}
                                                        onCheckedChange={(value) =>
                                                            field.onChange(value !== true)
                                                        }
                                                    />
                                                    Правило активно
                                                </Label>
                                            )}
                                        />
                                    ) : (
                                        status
                                    )}
                                    {editGroups && (
                                        <div className="space-y-4 sm:pl-8">
                                            {parameterCatalog.loading ? (
                                                <DataState
                                                    tone="loading"
                                                    title="Загрузка диагностических параметров…"
                                                />
                                            ) : parameterCatalogUnavailable ? (
                                                <DataState
                                                    tone="error"
                                                    title="Не удалось загрузить справочник параметров"
                                                    action={
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            onClick={parameterCatalog.retry}
                                                        >
                                                            Повторить
                                                        </Button>
                                                    }
                                                />
                                            ) : null}
                                            {groups.fields.length === 0 && (
                                                <p className="text-muted-foreground text-sm">
                                                    Нет групп диагностических параметров
                                                </p>
                                            )}
                                            {groups.fields.map((group, groupIndex) => (
                                                <RuleGroupTables
                                                    key={`${group.id}:${groupIndex}`}
                                                    groupIndex={groupIndex}
                                                    savedLocators={
                                                        defaults.associations.find(
                                                            ({ordinal}) =>
                                                                ordinal === group.ordinal,
                                                        )?.locators
                                                    }
                                                    parameters={availableParameters}
                                                    blocked={blocked}
                                                    onRemoveGroup={
                                                        groups.fields.length > 1
                                                            ? () => groups.remove(groupIndex)
                                                            : undefined
                                                    }
                                                    title={
                                                        groups.fields.length === 1
                                                            ? 'Диагностические параметры'
                                                            : `Группа ${groupIndex + 1}`
                                                    }
                                                />
                                            ))}
                                            <Button
                                                type="button"
                                                variant="outline"
                                                aria-label="Добавить группу диагностических параметров"
                                                title="Добавить группу диагностических параметров"
                                                className="in-catalogs:catalog-action-outline in-catalogs:h-auto! h-auto min-h-8 max-w-full leading-5 text-balance whitespace-normal"
                                                disabled={blocked}
                                                onClick={addGroup}
                                            >
                                                Добавить группу диагностических параметров
                                            </Button>
                                        </div>
                                    )}
                                    {!editGroups && parameterPreview}
                                </>
                            ) : (
                                <div className="sm:pl-8">
                                    {inCatalogs ? (
                                        <RepairAssignments
                                            catalog={repairWorks}
                                            blocked={blocked}
                                        />
                                    ) : (
                                        <RuleRepairTables
                                            repairs={repairWorks.items}
                                            creation={repairWorks.creation}
                                            blocked={blocked}
                                        />
                                    )}
                                </div>
                            )}
                        </fieldset>
                    </div>
                </Body>
            </form>
        </FormProvider>
    )
}
