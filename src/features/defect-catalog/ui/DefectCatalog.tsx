import {useQuery} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

import type {CatalogItem} from '@/entities/catalog'
import {
    catalogsRepository,
    useCatalogReferenceDefect,
    useElementCatalog,
} from '@/features/catalog-tree'
import {queryKeys} from '@/shared/api'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {DescriptionList} from '@/shared/ui/description-list'
import {EditorHeader} from '@/shared/ui/editor-header'
import {ResizableHandle, ResizablePanel, ResizablePanelGroup} from '@/shared/ui/resizable'
import {ScrollArea, ScrollPanel} from '@/shared/ui/scroll-area'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

import {useDefectRepairWorks} from '../hooks/useDefectRepairWorks'
import {defectRecord, defectTargetName} from '../model/defect-preview'
import {DefectBrowserTree} from './DefectBrowserTree'
import {DefectPreviewForm} from './DefectPreviewForm'
import {DefectRuleActions} from './DefectRuleActions'

export function DefectCatalog({
    selectedId,
    hasExplicitSelection,
    onSelect,
    onDeleted,
    onSelectionResolved,
    className,
    suppliedItems,
    filterStorageKey,
    layout,
}: {
    selectedId?: number
    hasExplicitSelection?: boolean
    onSelect: (id: number) => void
    onDeleted?: () => void
    onSelectionResolved?: () => void
    className?: string
    suppliedItems?: CatalogItem[]
    filterStorageKey?: string
    layout?: 'catalogs'
}) {
    const inCatalogs = layout === 'catalogs'
    const [group, setGroup] = useState<{
        id: number
        index: number
        details: CatalogItem['details']
    }>()
    const [selection, setSelection] = useState<{cardId: number; sourceId: number}>()
    const defects = useElementCatalog('diag_state')
    const items = suppliedItems ?? defects.items
    const catalogs = useQuery({
        queryKey: queryKeys.catalogs.list,
        queryFn: catalogsRepository.getCatalogs,
    })
    const categories = useQuery({
        queryKey: queryKeys.catalogs.categories(),
        queryFn: catalogsRepository.getCategories,
    })
    const parameters = useElementCatalog('diag_param')
    const repairWorks = useDefectRepairWorks(catalogs.data, categories.data, !categories.isError)
    const catalogsUnavailable = catalogs.isError && !catalogs.data
    const catalogLoadFailed =
        catalogs.isError || categories.isError || (!suppliedItems && defects.error)
    const catalogLoaded =
        catalogs.isSuccess &&
        categories.isSuccess &&
        (suppliedItems !== undefined || (!defects.loading && !defects.error))
    const retryCatalog = (
        <Button
            onClick={() => {
                if (suppliedItems) void catalogs.refetch()
                else defects.retry()
                void categories.refetch()
            }}
        >
            Повторить
        </Button>
    )
    const item = items.find((row) => row.id === selectedId)
    const itemId = item?.id
    const cardRules = useCatalogReferenceDefect(itemId)
    const snapshot = cardRules.data
    const rules = snapshot?.rules ?? []
    const selectedSourceId = selection?.cardId === itemId ? selection?.sourceId : undefined
    const rule =
        rules.length === 1 ? rules[0] : rules.find((entry) => entry.sourceId === selectedSourceId)
    const groupIndex = group?.id === selectedId ? group?.index : undefined
    // Группы в дереве берутся из карточки. Индексы явно связанного правила могут отличаться.
    const previewRule =
        groupIndex !== undefined && snapshot?.linkOrigin === 'explicit' ? undefined : rule

    useEffect(() => {
        if (itemId !== undefined) onSelectionResolved?.()
    }, [itemId, onSelectionResolved])

    useEffect(() => {
        if (itemId !== undefined && cardRules.isError)
            toast.error('Не удалось загрузить правило расчёта для этого дефекта.')
    }, [itemId, cardRules.isError])

    const details = defectRecord(item?.details)
    const ruleType = rule ? snapshot?.catalogCard.categoryPath?.split('/').at(-1) : undefined
    const typeId = details.type_id
    const targetNumber =
        typeof rule?.targetNumber === 'number'
            ? rule.targetNumber + 1
            : details.referenceGraphBindingVersion === 1 && typeof details.targetIndex === 'number'
              ? details.targetIndex + 1
              : (details.targetNumber ?? details.targetIndex)
    const targetNumberLabel =
        typeof targetNumber === 'string' || typeof targetNumber === 'number'
            ? String(targetNumber)
            : ''
    const alternative = rule?.alternative ?? details.alternative
    const scope = rule?.scopeName ?? details.scopeName ?? details.scope
    const hasSavedProperties =
        Array.isArray(details.associations) ||
        Array.isArray(details.repairJobsRaw) ||
        Array.isArray(details.repairJobIds)
    const typeCategory = categories.data?.find(
        (category) =>
            String(category.id) === String(typeId) &&
            !category.deleted_at &&
            catalogs.data?.some(
                (catalog) =>
                    catalog.id === category.catalog_id &&
                    catalog.type === 'diag_state' &&
                    catalog.is_editable_by_user,
            ),
    )
    const targetType =
        ruleType ??
        typeCategory?.name ??
        defectTargetName(
            rule?.targetClassId ?? details.targetClassId ?? details.sourceTargetClassId,
        ) ??
        (typeof details.targetType === 'string' ? details.targetType : undefined)
    const unknownTarget = typeId ? 'Не найден' : 'Не указан'
    const catalogTargetType = defectTargetName(rule?.targetClassId) ?? targetType
    const catalogTargetTypeLabel =
        catalogTargetType && catalogTargetType !== '0' ? catalogTargetType : unknownTarget
    const cardFields = inCatalogs
        ? []
        : ([
              ['Название', item?.name],
              ['Тип', targetType ?? unknownTarget],
              ['Номер целевого элемента', targetNumberLabel || 'Не указан'],
              ['Код', item?.ciid ?? undefined],
          ] as const)
    const DetailsScroll = inCatalogs ? ScrollPanel : ScrollArea
    const inlineEditor = inCatalogs && groupIndex === undefined && rules.length === 1
    const description = (
        <DescriptionList
            variant={inCatalogs ? 'form' : undefined}
            fields={[
                ...cardFields,
                [
                    'Вид',
                    typeof alternative === 'boolean'
                        ? alternative
                            ? 'Альтернативный'
                            : 'Основной'
                        : undefined,
                ],
                ['Область', typeof scope === 'string' ? scope : undefined],
            ]}
        />
    )
    const header = item && (
        <div className="space-y-4">
            {inCatalogs ? (
                <EditorHeader
                    prefix={
                        groupIndex === undefined && (
                            <span className="text-muted-foreground text-sm">Название</span>
                        )
                    }
                    title={groupIndex === undefined ? item.name : 'Состав группы'}
                />
            ) : (
                <h3 className="text-foreground text-xl font-medium wrap-anywhere">
                    {groupIndex === undefined ? item.name : 'Состав группы'}
                </h3>
            )}
            {groupIndex === undefined && (
                <div className="text-foreground in-catalogs:catalog-fields in-catalogs:space-y-3 max-w-213">
                    {inCatalogs && (
                        <fieldset className="border-gray-40 min-w-0 rounded-lg border p-3">
                            <legend className="px-1 font-semibold">Целевой элемент</legend>
                            <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4">
                                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2">
                                    <dt className="font-semibold">Тип</dt>
                                    <dd className="catalog-field border wrap-anywhere">
                                        {catalogTargetTypeLabel}
                                    </dd>
                                </div>
                                <div className="flex items-center gap-x-2">
                                    <dt className="font-semibold">Номер</dt>
                                    <dd className="catalog-field w-24 border wrap-anywhere tabular-nums">
                                        {targetNumberLabel || 'Не указан'}
                                    </dd>
                                </div>
                            </dl>
                        </fieldset>
                    )}
                    {description}
                </div>
            )}
        </div>
    )
    const actions = item && rule && (
        <DefectRuleActions
            inCatalogs={inCatalogs}
            key={`${item.id}:${rule.sourceId}`}
            item={item}
            rule={rule}
            categories={inCatalogs && !categories.isError ? categories.data : undefined}
            header={inlineEditor ? header : undefined}
            description={description}
            editSha={
                !cardRules.isError &&
                snapshot?.linkOrigin === 'legacy-single' &&
                snapshot.shaParityVerified === true
                    ? snapshot.graphSemanticSha256
                    : undefined
            }
            parameterCatalog={parameters}
            repairWorks={repairWorks}
        />
    )
    return (
        <ResizablePanelGroup
            orientation="horizontal"
            className={cn('min-h-0', inCatalogs && 'catalogs-defects', className)}
        >
            <ResizablePanel
                defaultSize={inCatalogs ? '20%' : 300}
                minSize={160}
                maxSize={500}
                groupResizeBehavior="preserve-pixel-size"
                className={inCatalogs ? 'z-10 shadow-lg' : undefined}
                style={{overflow: 'hidden'}}
            >
                {(!suppliedItems && defects.error && !items.length) ||
                catalogsUnavailable ||
                (categories.isError && !categories.data) ? (
                    <DataState
                        tone="error"
                        title="Не удалось загрузить справочник дефектов"
                        action={retryCatalog}
                    />
                ) : (!suppliedItems && defects.loading) ||
                  catalogs.isPending ||
                  categories.isPending ? (
                    <DataState tone="loading" title="Загрузка справочника дефектов" />
                ) : (
                    <DefectBrowserTree
                        card={cardRules}
                        onDeleted={onDeleted}
                        layout={layout}
                        filterStorageKey={filterStorageKey}
                        catalogs={catalogs.data ?? []}
                        categories={categories.data ?? []}
                        items={items}
                        selectedId={selectedId}
                        selectedGroupIndex={groupIndex}
                        selectedGroupDetails={group?.details}
                        parameters={parameters.items}
                        onSelect={(nextId) => {
                            onSelect(nextId)
                            setGroup(undefined)
                            if (nextId !== selectedId) setSelection(undefined)
                        }}
                        onSelectGroup={(nextId, index, details) => {
                            onSelect(nextId)
                            setGroup({id: nextId, index, details})
                            if (nextId !== selectedId) setSelection(undefined)
                        }}
                    />
                )}
            </ResizablePanel>
            <ResizableHandle
                aria-label="Ширина дерева справочника"
                withHandle={!inCatalogs}
                className={inCatalogs ? 'hover:bg-gray-30 z-20 bg-transparent' : undefined}
            />
            <ResizablePanel
                minSize="30%"
                className={inCatalogs ? 'p-2' : undefined}
                style={inCatalogs ? {overflow: 'clip'} : undefined}
            >
                <section
                    aria-label="Свойства записи справочника"
                    className="in-catalogs:p-4 in-catalogs:text-black h-full min-h-0"
                >
                    {inlineEditor ? (
                        actions
                    ) : (
                        <DetailsScroll
                            className="in-catalogs:text-black in-catalogs:p-0 h-full min-h-0 p-4 text-[#36465e]"
                            contentClassName="space-y-4"
                        >
                            {item ? (
                                <>
                                    {header}
                                    {cardRules.isPending && <p>Загрузка правила…</p>}
                                    {snapshot && rules.length === 0 && (
                                        <p className="text-muted-foreground text-sm">
                                            Правила не назначены
                                        </p>
                                    )}
                                    {groupIndex === undefined && rules.length > 1 && (
                                        <Select
                                            value={rule ? String(rule.sourceId) : ''}
                                            onValueChange={(value) => {
                                                setSelection({
                                                    cardId: item.id,
                                                    sourceId: Number(value),
                                                })
                                            }}
                                        >
                                            <SelectTrigger
                                                aria-label="Связанное правило"
                                                className="max-w-full"
                                            >
                                                <SelectValue placeholder="Выберите связанное правило" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {rules.map(({sourceId, name}) => (
                                                    <SelectItem
                                                        key={sourceId}
                                                        value={String(sourceId)}
                                                    >
                                                        {rules.some(
                                                            (other) =>
                                                                other.sourceId !== sourceId &&
                                                                other.name === name,
                                                        )
                                                            ? `${name} (ID ${sourceId})`
                                                            : name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}
                                    {parameters.error && !previewRule && hasSavedProperties && (
                                        <div role="alert">
                                            Не удалось загрузить параметры.
                                            <Button
                                                onClick={() => {
                                                    parameters.retry()
                                                }}
                                            >
                                                Повторить
                                            </Button>
                                        </div>
                                    )}
                                    {groupIndex === undefined && rule
                                        ? actions
                                        : (previewRule ||
                                              (hasSavedProperties &&
                                                  (groupIndex !== undefined ||
                                                      rules.length === 0))) && (
                                              <DefectPreviewForm
                                                  inCatalogs={inCatalogs}
                                                  key={item.id}
                                                  item={item}
                                                  rule={previewRule}
                                                  parameters={parameters.items}
                                                  repairWorks={repairWorks.items}
                                                  groupIndex={groupIndex}
                                              />
                                          )}
                                </>
                            ) : hasExplicitSelection && catalogLoadFailed ? (
                                <DataState
                                    tone="error"
                                    title="Не удалось загрузить выбранный дефект"
                                    action={retryCatalog}
                                />
                            ) : hasExplicitSelection && catalogLoaded ? (
                                <DataState title="Запись недоступна в выбранном справочнике" />
                            ) : (
                                <p className="text-muted-foreground in-catalogs:text-center in-catalogs:text-base text-sm">
                                    Выберите дефект из дерева
                                </p>
                            )}
                        </DetailsScroll>
                    )}
                </section>
            </ResizablePanel>
        </ResizablePanelGroup>
    )
}
