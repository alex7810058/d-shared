import {useEffect, useId} from 'react'
import {Controller, useWatch} from 'react-hook-form'

import type {CatalogItem} from '@/entities/catalog'
import {Checkbox} from '@/shared/ui/checkbox'
import {EditorHeader, EditorActions} from '@/shared/ui/editor-header'
import {Input} from '@/shared/ui/input'
import {ScrollPanel} from '@/shared/ui/scroll-area'
import {SelectField} from '@/shared/ui/select-field'

import {useDiagnosticParameterForm} from '../hooks/useDiagnosticParameterForm'
import {useDiagnosticParameterSections} from '../hooks/useDiagnosticParameterSections'
import type {ParameterDraft, ParameterEdit} from '../model/diagnostic-parameter-draft'
import {parameterFormulaField} from '../model/diagnostic-parameter-fields'
import {directionOptions} from '../model/diagnostic-parameter-options'
import {DiagnosticParameterExpressionControl} from './DiagnosticParameterExpressionControl'
import {DiagnosticParameterSection} from './DiagnosticParameterSection'
import {DiagnosticParameterZoneField} from './DiagnosticParameterZoneField'

export function DiagnosticParameterForm({
    entry,
    canRename,
    catalog,
    pending,
    onCancel,
    onSubmit,
}: {
    entry: ParameterEdit
    canRename: boolean
    catalog: CatalogItem[]
    pending: boolean
    onCancel: () => void
    onSubmit: (draft: ParameterDraft, originalScheme: string) => void
}) {
    const {
        control,
        register,
        handleSubmit,
        formState,
        setFocus,
        parameterNames,
        registerFormula,
        averagingCenterError,
        setAveragingEnabled,
    } = useDiagnosticParameterForm(entry, catalog)
    useEffect(() => {
        if (entry.mode !== 'edit') setFocus('name')
    }, [entry.mode, setFocus])
    const averagingWidthId = useId()
    const averagingErrorId = useId()
    const [scheme, halfZone, manualInput, scalar] = useWatch({
        control,
        name: ['scheme', 'halfZone', 'manualInput', 'scalar'],
    })
    const {sections, isSectionOpen, setSectionOpen, focusFormulaError} =
        useDiagnosticParameterSections(
            {scheme, halfZone, manualInput, scalar},
            parameterNames,
            setFocus,
        )
    const title =
        entry.mode === 'edit'
            ? entry.item.name
            : entry.mode === 'copy'
              ? 'Создание по примеру'
              : 'Добавить диагностический параметр'

    return (
        <form
            aria-label={title}
            className="flex h-full min-h-0 flex-col gap-4 p-4"
            noValidate
            onSubmit={handleSubmit(
                (draft) => onSubmit(draft, formState.defaultValues?.scheme ?? ''),
                focusFormulaError,
            )}
        >
            <EditorHeader title={title}>
                <EditorActions
                    cancelDisabled={pending}
                    onCancel={onCancel}
                    submitDisabled={pending}
                    submitLabel={pending ? 'Сохранение…' : 'Сохранить'}
                />
            </EditorHeader>
            <ScrollPanel>
                <fieldset disabled={pending} className="min-w-0 space-y-4">
                    {sections.map((section) => (
                        <DiagnosticParameterSection
                            key={section.key}
                            title={section.title}
                            description={section.description}
                            keepMounted
                            open={isSectionOpen(section.key)}
                            onOpenChange={(open) => setSectionOpen(section.key, open)}
                        >
                            {section.fields.map((field) => {
                                const {key, label} = field
                                const formulaKey = parameterFormulaField(key)
                                if (field.kind === 'zone-expression')
                                    return (
                                        <DiagnosticParameterZoneField
                                            key={key}
                                            label={label}
                                            unitKey={field.unitKey}
                                            control={control}
                                            input={registerFormula(field.key)}
                                            error={formState.errors[field.key]?.message}
                                            disabled={pending}
                                        />
                                    )
                                if (field.kind === 'check')
                                    return (
                                        <Controller
                                            key={key}
                                            name={field.key}
                                            control={control}
                                            render={({field: value}) => {
                                                const averaging = key === 'averageWide'
                                                const error = averaging
                                                    ? averagingCenterError
                                                    : undefined
                                                const disabledCenterError =
                                                    !value.value && error
                                                        ? `${error}. Установите флажок, чтобы исправить или очистить выражение.`
                                                        : undefined
                                                const checkbox = (
                                                    <label className="flex items-center gap-2">
                                                        <Checkbox
                                                            ref={value.ref}
                                                            checked={value.value}
                                                            onCheckedChange={(checked) => {
                                                                const enabled = checked === true
                                                                if (averaging)
                                                                    setAveragingEnabled(enabled)
                                                                else value.onChange(enabled)
                                                            }}
                                                            aria-invalid={
                                                                disabledCenterError
                                                                    ? true
                                                                    : undefined
                                                            }
                                                            aria-describedby={
                                                                disabledCenterError
                                                                    ? averagingErrorId
                                                                    : undefined
                                                            }
                                                            disabled={pending}
                                                        />
                                                        {label}
                                                    </label>
                                                )
                                                if (!averaging) return checkbox
                                                return (
                                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                                                        {checkbox}
                                                        <div className="flex min-w-0 items-start gap-2">
                                                            <DiagnosticParameterExpressionControl
                                                                compact
                                                                label="Центр диапазона определения среднего"
                                                                control={control}
                                                                describedBy={averagingWidthId}
                                                                errorId={averagingErrorId}
                                                                disabled={!value.value || pending}
                                                                input={registerFormula(
                                                                    'gearFrequency',
                                                                )}
                                                                error={disabledCenterError ?? error}
                                                            />
                                                            <span
                                                                id={averagingWidthId}
                                                                className="py-1 text-sm whitespace-nowrap"
                                                            >
                                                                ± 4,5·Fоб
                                                            </span>
                                                        </div>
                                                    </div>
                                                )
                                            }}
                                        />
                                    )
                                if (field.kind === 'directions')
                                    return (
                                        <Controller
                                            key={key}
                                            name={field.key}
                                            control={control}
                                            render={({field: value}) => (
                                                <fieldset className="space-y-2">
                                                    <legend className="mb-1 font-semibold">
                                                        {label}
                                                    </legend>
                                                    {directionOptions.map((option) => (
                                                        <label
                                                            key={option.value}
                                                            className="flex items-center gap-2"
                                                        >
                                                            <Checkbox
                                                                checked={value.value.includes(
                                                                    option.value,
                                                                )}
                                                                onCheckedChange={(checked) =>
                                                                    value.onChange(
                                                                        checked === true
                                                                            ? [
                                                                                  ...value.value,
                                                                                  option.value,
                                                                              ]
                                                                            : value.value.filter(
                                                                                  (direction) =>
                                                                                      direction !==
                                                                                      option.value,
                                                                              ),
                                                                    )
                                                                }
                                                                disabled={pending}
                                                            />
                                                            {option.label}
                                                        </label>
                                                    ))}
                                                </fieldset>
                                            )}
                                        />
                                    )
                                return (
                                    <div key={key} className="catalog-field-row">
                                        <label
                                            htmlFor={`diagnostic-${key}`}
                                            className="py-1 font-semibold"
                                        >
                                            {label}
                                        </label>
                                        {field.kind === 'select' ? (
                                            <Controller
                                                name={field.key}
                                                control={control}
                                                render={({field: value}) => (
                                                    <SelectField
                                                        id={`diagnostic-${key}`}
                                                        value={value.value}
                                                        options={field.options}
                                                        placeholder="Выберите значение"
                                                        onValueChange={value.onChange}
                                                        disabled={pending}
                                                        className="catalog-field h-8 w-full"
                                                    />
                                                )}
                                            />
                                        ) : field.kind === 'expression' ? (
                                            <DiagnosticParameterExpressionControl
                                                id={`diagnostic-${key}`}
                                                label={label}
                                                control={control}
                                                formula={formulaKey !== undefined}
                                                input={
                                                    formulaKey
                                                        ? registerFormula(formulaKey)
                                                        : register(key)
                                                }
                                                error={formState.errors[key]?.message}
                                                disabled={pending}
                                            />
                                        ) : (
                                            <Input
                                                className="catalog-field h-8"
                                                id={`diagnostic-${key}`}
                                                {...register(field.key)}
                                                readOnly={
                                                    entry.mode === 'edit' &&
                                                    key === 'name' &&
                                                    !canRename
                                                }
                                                required={key === 'name'}
                                                autoComplete="off"
                                            />
                                        )}
                                    </div>
                                )
                            })}
                        </DiagnosticParameterSection>
                    ))}
                </fieldset>
            </ScrollPanel>
        </form>
    )
}
