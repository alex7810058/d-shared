import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import type {CatalogItemBase} from '@/entities/catalog'
import {
    BearingForm,
    useBearingCatalogCreation,
    useRenameBearingFirm,
    type BearingKind,
    type BearingPrefillSource,
} from '@/features/bearing-editor'
import {bearingFolderNodeId, type CatalogNode} from '@/features/catalog-tree'
import {getNatsErrorMessage} from '@/shared/api'
import {Checkbox} from '@/shared/ui/checkbox'
import {EditorHeader, EditorActions} from '@/shared/ui/editor-header'
import {Input} from '@/shared/ui/input'
import {ScrollPanel} from '@/shared/ui/scroll-area'

import {useBearingCreationSave, type BearingCreationMode} from '../hooks/useBearingCreation'

const COEFFICIENT_SUFFIX = '_coef'

export function BearingCreation({
    mode,
    catalogId,
    firms,
    items,
    fixedKind,
    initialFirmId,
    initialTypeId,
    firmToEdit,
    example,
    prefill,
    onCancel,
    onSaved,
}: {
    mode: BearingCreationMode
    catalogId: number
    firms: CatalogNode[]
    items: CatalogItemBase[] | undefined
    fixedKind?: BearingKind
    initialFirmId?: number
    initialTypeId?: number
    firmToEdit?: CatalogNode
    example?: CatalogItemBase
    prefill?: BearingPrefillSource
    onCancel: () => void
    onSaved: (id: string) => void
}) {
    const selectCreated = useBearingCreationSave(onSaved)

    return (
        <section
            aria-label={
                mode === 'edit-firm' ? 'Редактирование фирмы' : 'Создание записи справочника'
            }
            className="h-full min-h-0 p-4"
        >
            {mode === 'bearing' || mode === 'copy-bearing' ? (
                <BearingForm
                    catalogId={catalogId}
                    selected={null}
                    example={example}
                    prefill={prefill}
                    firms={firms}
                    items={items}
                    fixedKind={fixedKind}
                    initialFirmId={initialFirmId}
                    initialTypeId={initialTypeId}
                    onCancel={onCancel}
                    onSaved={(id) => {
                        if (id !== null) selectCreated(String(id))
                    }}
                />
            ) : (
                <BearingGroupForm
                    mode={mode}
                    catalogId={catalogId}
                    firmToEdit={firmToEdit}
                    existing={firms}
                    onCancel={onCancel}
                    onSaved={selectCreated}
                />
            )}
        </section>
    )
}

function BearingGroupForm({
    mode,
    catalogId,
    firmToEdit,
    existing,
    onCancel,
    onSaved,
}: {
    mode: 'firm' | 'edit-firm'
    catalogId: number
    firmToEdit?: CatalogNode
    existing: CatalogNode[]
    onCancel: () => void
    onSaved: (id: string) => void
}) {
    const createFolder = useBearingCatalogCreation()
    const renameFirm = useRenameBearingFirm()
    const {
        register,
        handleSubmit,
        control,
        setValue,
        formState: {errors, isSubmitting},
    } = useForm({
        defaultValues: {name: firmToEdit?.name ?? ''},
    })
    const name = useWatch({control, name: 'name'}).trim()
    const hasSuffix = name.endsWith(COEFFICIENT_SUFFIX)
    const editing = mode === 'edit-firm'
    const firmId = firmToEdit?.bearingCategoryId

    return (
        <form
            className="flex h-full min-h-0 flex-col gap-4"
            onSubmit={handleSubmit(async ({name}) => {
                try {
                    if (editing) {
                        if (firmId === undefined || name.trim() === firmToEdit?.name) return
                        await renameFirm.mutateAsync({id: firmId, name: name.trim()})
                        onSaved(bearingFolderNodeId(firmId))
                        return
                    }
                    const {id} = await createFolder.mutateAsync({
                        name: name.trim(),
                        catalogId,
                        parentId: null,
                    })
                    onSaved(bearingFolderNodeId(id))
                } catch (error) {
                    toast.error(getNatsErrorMessage(error))
                }
            })}
        >
            <EditorHeader title={editing ? 'Редактировать фирму' : 'Добавить фирму'}>
                <EditorActions
                    cancelDisabled={isSubmitting}
                    onCancel={onCancel}
                    submitDisabled={
                        isSubmitting ||
                        (editing && (firmId === undefined || name === firmToEdit?.name))
                    }
                    submitLabel={editing ? 'Сохранить' : 'Создать'}
                />
            </EditorHeader>
            <ScrollPanel>
                <div className="catalog-fields space-y-4">
                    <label htmlFor="bearing-group-name" className="catalog-field-row font-semibold">
                        Название
                        <Input
                            id="bearing-group-name"
                            className="catalog-field h-8"
                            disabled={isSubmitting}
                            aria-invalid={!!errors.name}
                            aria-describedby={errors.name ? 'bearing-group-name-error' : undefined}
                            {...register('name', {
                                validate: (value) => {
                                    const trimmed = value.trim()
                                    const baseName = trimmed.endsWith(COEFFICIENT_SUFFIX)
                                        ? trimmed.slice(0, -COEFFICIENT_SUFFIX.length).trim()
                                        : trimmed
                                    if (!baseName) return 'Введите название'
                                    if (baseName.length < 2) return 'Введите хотя бы два символа'
                                    if (
                                        existing.some(
                                            (node) =>
                                                node.id !== firmToEdit?.id &&
                                                node.name.toLocaleLowerCase('ru') ===
                                                    trimmed.toLocaleLowerCase('ru'),
                                        )
                                    )
                                        return 'Запись с таким названием уже существует'
                                    return true
                                },
                            })}
                        />
                    </label>
                    <div className="catalog-field-row">
                        <span className="font-semibold">Коэффициент</span>
                        <div className="flex items-center gap-2 text-sm">
                            <Checkbox
                                id="bearing-firm-coefficient"
                                checked={hasSuffix}
                                disabled={isSubmitting}
                                onCheckedChange={(checked) =>
                                    setValue(
                                        'name',
                                        checked === true
                                            ? `${name}${COEFFICIENT_SUFFIX}`
                                            : name.slice(0, -COEFFICIENT_SUFFIX.length),
                                        {shouldValidate: Boolean(errors.name)},
                                    )
                                }
                            />
                            <label htmlFor="bearing-firm-coefficient">
                                Добавить постфикс _coef
                            </label>
                        </div>
                    </div>
                    {errors.name && (
                        <p id="bearing-group-name-error" className="text-critical-text text-sm">
                            {errors.name.message}
                        </p>
                    )}
                </div>
            </ScrollPanel>
        </form>
    )
}
