import {useEffect, useMemo, useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import type {CatalogItemBase} from '@/entities/catalog'
import {useSessionStore} from '@/entities/session'
import type {CatalogNode} from '@/features/catalog-tree'
import {getNatsErrorMessage} from '@/shared/api'
import {EditorHeader, EditorActions} from '@/shared/ui/editor-header'
import {Input} from '@/shared/ui/input'
import {ScrollPanel} from '@/shared/ui/scroll-area'
import {SelectField} from '@/shared/ui/select-field'

import {useBearingForm} from '../hooks/useBearingForm'
import {useSlideNameWarning} from '../hooks/useSlideNameWarning'
import {bearingRollingGeometryFields} from '../model/geometry-fields'
import {
    bearingOriginLabel,
    bearingTypeOptions,
    emptyBearing,
    isBearingCoefficientFirm,
    toBearingPrefill,
    toDetails,
    toDto,
    toFormValues,
} from '../model/mappers'
import type {BearingFormValues, BearingKind, BearingPrefillSource} from '../model/types'
import {BearingRollingFields} from './BearingRollingFields'
import {BearingSlideFields} from './BearingSlideFields'
import {BearingTypeField} from './BearingTypeField'

type Props = {
    catalogId: number | null
    /** Выбранный узел дерева. `null` — режим создания. */
    selected: CatalogItemBase | null
    example?: CatalogItemBase
    prefill?: BearingPrefillSource
    firms: CatalogNode[]
    items: CatalogItemBase[] | undefined
    fixedKind?: BearingKind
    initialFirmId?: number
    initialTypeId?: number
    parentTypeId?: number
    onSaved?: (createdId: number | null) => void
    onCancel?: () => void
}

export function BearingForm({
    catalogId,
    selected,
    example,
    prefill,
    firms,
    items,
    fixedKind,
    initialFirmId,
    initialTypeId,
    parentTypeId,
    onSaved,
    onCancel,
}: Props) {
    const {create, createType, update, refreshAfterConflict, refreshing} = useBearingForm(
        selected?.catalog_id,
    )
    const superAdmin = useSessionStore((state) => state.user?.isSuperAdministrator)
    const warnDuplicate = useSlideNameWarning(
        selected,
        firms.find((node) => node.bearingCategoryId === initialFirmId),
    )
    const [typeFieldRevision, setTypeFieldRevision] = useState(0)
    const defaultFirm = initialFirmId === undefined ? '' : String(initialFirmId)
    const [prefilledDetails] = useState(() => {
        if (selected || example || !prefill || initialFirmId === undefined) return {}
        const target = firms.find((node) => node.bearingCategoryId === initialFirmId)
        return target ? toBearingPrefill(prefill, fixedKind ?? 'rolling', target.name) : {}
    })
    const defaultValues = useMemo(() => {
        const values = toFormValues(
            selected ?? example ?? null,
            defaultFirm,
            selected ? parentTypeId : initialTypeId,
        )
        if (selected) return values
        if (example) return {...values, name: ''}
        return {...values, ...prefilledDetails, kind: fixedKind ?? values.kind}
    }, [selected, example, defaultFirm, initialTypeId, parentTypeId, fixedKind, prefilledDetails])
    const form = useForm<BearingFormValues>({defaultValues})
    const kind = defaultValues.kind
    const firmId = useWatch({control: form.control, name: 'firmId'})
    const typeId = useWatch({control: form.control, name: 'type_id'})
    const firm = firms.find((node) => String(node.bearingCategoryId) === firmId)
    const firmCategoryId = firm?.bearingCategoryId
    const types = bearingTypeOptions(
        items,
        firmCategoryId,
        firmId === defaultFirm ? initialTypeId : undefined,
    )
    const isCoefFirm = isBearingCoefficientFirm(firm?.name)

    useEffect(() => {
        form.reset(defaultValues)
    }, [form, defaultValues])

    if (!catalogId) {
        return <p className="p-3 text-sm">Справочник подшипников не найден.</p>
    }

    const pending = refreshing || create.isPending || createType.isPending || update.isPending
    const {dirtyFields} = form.formState
    const editableDetails = toDetails({...emptyBearing(), kind})
    const hasChanges =
        Boolean(dirtyFields.name || dirtyFields.firmId) ||
        Object.keys(dirtyFields).some((key) => Object.hasOwn(editableDetails, key))
    const saveDisabled =
        pending || firmCategoryId === undefined || (selected !== null && !hasChanges)

    function changeFirm(value: string) {
        const nextFirm = firms.find((node) => String(node.bearingCategoryId) === value)
        if (
            kind === 'rolling' &&
            !selected &&
            isCoefFirm !== isBearingCoefficientFirm(nextFirm?.name)
        ) {
            for (const [key] of bearingRollingGeometryFields)
                form.setValue(key, '', {shouldDirty: true})
        }
        form.setValue('firmId', value, {shouldDirty: true})
        form.setValue('type_id', null, {shouldDirty: true})
    }

    async function onSubmit(values: BearingFormValues) {
        if (saveDisabled || firmCategoryId === undefined || !firm) return
        if (kind === 'slide') warnDuplicate(firm, values.name)
        const parentId =
            selected?.parent_id != null &&
            values.firmId === defaultFirm &&
            (parentTypeId === undefined || !dirtyFields.type_id)
                ? selected.parent_id
                : firmCategoryId
        const dto = toDto(
            {...values, kind},
            catalogId!,
            parentId,
            selected ? {selected} : {userDefined: !superAdmin, example},
        )
        let savedId: number | null = null
        try {
            if (selected) {
                const saved = await update.mutateAsync({original: selected, dto})
                form.reset(
                    toFormValues(
                        saved,
                        values.firmId,
                        saved.parent_id === selected.parent_id ? parentTypeId : undefined,
                    ),
                )
            } else {
                const {id} = await create.mutateAsync(dto)
                form.reset({...emptyBearing(), kind})
                savedId = id
            }
        } catch (error) {
            toast.error(
                selected
                    ? 'Не удалось сохранить изменения подшипника'
                    : 'Не удалось добавить подшипник',
                {
                    description:
                        error instanceof Error && error.message.includes('CATALOG_ITEM_STALE')
                            ? 'Карточку изменили или удалили. После отмены правок справочник обновится.'
                            : getNatsErrorMessage(error),
                },
            )
            return
        }
        toast.success(selected ? 'Изменения подшипника сохранены' : 'Подшипник добавлен')
        onSaved?.(savedId)
    }

    const title = selected ? selected.name || 'Подшипник' : 'Новый подшипник'
    return (
        <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            aria-busy={pending}
            className="flex h-full min-h-0 flex-col gap-4"
        >
            <EditorHeader
                title={title}
                prefix={
                    <span className="text-muted-foreground text-sm">
                        {kind === 'rolling' ? 'Подшипник качения' : 'Подшипник скольжения'}
                    </span>
                }
            >
                <EditorActions
                    onCancel={() => {
                        form.reset(defaultValues)
                        void refreshAfterConflict()
                        setTypeFieldRevision((revision) => revision + 1)
                        onCancel?.()
                    }}
                    cancelDisabled={pending || (selected !== null && !hasChanges)}
                    submitDisabled={saveDisabled}
                    submitLabel={selected ? 'Сохранить' : 'Создать'}
                />
            </EditorHeader>
            <ScrollPanel>
                <fieldset disabled={pending} className="flex min-w-0 flex-col gap-4">
                    {selected && (
                        <p className="text-muted-foreground text-sm sm:pl-8">
                            {bearingOriginLabel(selected.details)}
                        </p>
                    )}
                    <div className="catalog-fields flex flex-col gap-4">
                        <label htmlFor="bearing-name" className="catalog-field-row">
                            <span className="font-semibold">Название</span>
                            <Input
                                id="bearing-name"
                                className="catalog-field h-8"
                                {...form.register('name', {
                                    validate: (value) =>
                                        Boolean(value.trim()) || 'Введите название',
                                })}
                                aria-invalid={Boolean(form.formState.errors.name)}
                                aria-describedby={
                                    form.formState.errors.name ? 'bearing-name-error' : undefined
                                }
                            />
                        </label>
                        {form.formState.errors.name && (
                            <p
                                id="bearing-name-error"
                                className="text-critical-text text-right text-sm"
                            >
                                {form.formState.errors.name.message}
                            </p>
                        )}

                        {kind === 'rolling' ? (
                            <BearingRollingFields form={form} isCoefFirm={isCoefFirm} />
                        ) : (
                            <BearingSlideFields form={form} />
                        )}

                        <div className="catalog-field-row">
                            <span className="font-semibold">Фирма</span>
                            <SelectField
                                aria-label="Фирма"
                                className="catalog-field h-8 w-full"
                                disabled={pending}
                                placeholder="Выберите фирму"
                                value={firmId}
                                onValueChange={changeFirm}
                                options={firms.flatMap(({bearingCategoryId, name}) =>
                                    bearingCategoryId === undefined
                                        ? []
                                        : [{value: String(bearingCategoryId), label: name}],
                                )}
                            />
                        </div>
                        <BearingTypeField
                            key={`${firmId}:${typeFieldRevision}`}
                            value={typeId ?? ''}
                            options={types.map(({id, name}) => ({value: String(id), label: name}))}
                            disabled={pending || firmCategoryId === undefined || !items}
                            pending={pending}
                            onChange={(value) =>
                                form.setValue('type_id', value || null, {shouldDirty: true})
                            }
                            onCreate={async (name) => {
                                if (firmCategoryId === undefined) throw new Error('Выберите фирму')
                                const saved = await createType.mutateAsync({
                                    name,
                                    catalogId,
                                    firmId: firmCategoryId,
                                })
                                return saved.id
                            }}
                        />
                    </div>
                </fieldset>
            </ScrollPanel>
        </form>
    )
}
