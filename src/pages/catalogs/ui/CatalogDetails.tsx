import type {CatalogItem, CatalogItemBase} from '@/entities/catalog'
import {BearingForm} from '@/features/bearing-editor'
import {
    bearingFolderNodeId,
    type CatalogNode,
    type CatalogsTreeState,
    type CatalogTreeTab,
} from '@/features/catalog-tree'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'
import {DescriptionList} from '@/shared/ui/description-list'
import {EditorHeader} from '@/shared/ui/editor-header'
import {ScrollPanel} from '@/shared/ui/scroll-area'

import {bearingFirmTypes, catalogNodePath} from '../model/catalog-details'
import {savedParameterSections} from '../model/diagnostic-parameter-fields'
import {BearingFirmDetails} from './BearingFirmDetails'
import {DiagnosticParameterSection} from './DiagnosticParameterSection'
import {RepairWorkDetails} from './RepairWorkDetails'

function ParameterProperties({item, catalog}: {item: CatalogItem; catalog: CatalogItem[]}) {
    return savedParameterSections(item, catalog).map(
        ({key, title, description, fields, checks}) => (
            <DiagnosticParameterSection key={key} title={title} description={description}>
                {fields.length > 0 && <DescriptionList variant="form" fields={fields} />}
                {checks.length > 0 && (
                    <div className="space-y-2">
                        {checks.map(({label, checked}) => (
                            <label key={label} className="flex items-center gap-2">
                                <Checkbox
                                    checked={checked}
                                    disabled
                                    className="disabled:opacity-100"
                                />
                                {label}
                            </label>
                        ))}
                    </div>
                )}
            </DiagnosticParameterSection>
        ),
    )
}

export function CatalogDetails({
    tab,
    selected,
    selectedId,
    hasExplicitSelection,
    treeState,
    nodes,
    bearingItems,
    bearingFirm,
    parameters,
    canEditParameter,
    onEditParameter,
    canEditCatalog,
    onRepairWorkSaved,
}: {
    tab: CatalogTreeTab
    selected: CatalogNode | undefined
    selectedId: string | null
    hasExplicitSelection: boolean
    treeState: CatalogsTreeState
    nodes: CatalogNode[]
    bearingItems: CatalogItemBase[] | undefined
    bearingFirm: {catalogId: number; total: number | null; filtered: number} | undefined
    parameters: CatalogItem[]
    canEditParameter: (item: CatalogItem) => boolean
    onEditParameter: (item: CatalogItem) => void
    canEditCatalog: boolean
    onRepairWorkSaved: (item: CatalogItem) => void
}) {
    if (!selected) {
        if (selectedId && treeState === 'loading')
            return <DataState tone="loading" title="Загрузка записи" className="m-4" />
        if (hasExplicitSelection && treeState === 'partial')
            return (
                <DataState
                    tone="partial"
                    title="Справочник загружен не полностью"
                    className="m-4"
                />
            )
        if (hasExplicitSelection && (treeState === 'ready' || treeState === 'empty'))
            return <DataState title="Запись недоступна в выбранном справочнике" className="m-4" />
        const prompt =
            tab === 'diagnostic-params'
                ? 'Выберите диагностический параметр из дерева'
                : tab === 'repair-works'
                  ? 'Выберите ремонтную работу из дерева'
                  : 'Выберите запись в дереве слева.'
        return <p className="text-muted-foreground p-4 text-center">{prompt}</p>
    }

    const item = selected.item
    if (tab === 'bearings' && item)
        return <BearingDetails key={item.id} item={item} nodes={nodes} items={bearingItems} />
    if (bearingFirm && selected.bearingCategoryId !== undefined)
        return (
            <BearingFirmDetails
                key={selected.id}
                firmName={selected.name}
                firmId={selected.bearingCategoryId}
                types={bearingFirmTypes(selected, bearingItems)}
                {...bearingFirm}
            />
        )
    if (tab === 'repair-works' && item && 'catalog_category_id' in item)
        return (
            <RepairWorkDetails
                key={item.id}
                item={item}
                canEdit={canEditCatalog}
                onSaved={onRepairWorkSaved}
            />
        )
    const parameter =
        tab === 'diagnostic-params' && item && 'catalog_category_id' in item ? item : null
    return (
        <section
            aria-label="Свойства записи справочника"
            className="flex h-full min-h-0 flex-col gap-4 p-4"
        >
            <EditorHeader title={selected.name}>
                {parameter && canEditParameter(parameter) && (
                    <Button
                        type="button"
                        variant="outline"
                        className="catalog-action-outline"
                        onClick={() => onEditParameter(parameter)}
                    >
                        Редактировать
                    </Button>
                )}
            </EditorHeader>
            <ScrollPanel contentClassName="space-y-4">
                {parameter && (
                    <ParameterProperties key={parameter.id} item={parameter} catalog={parameters} />
                )}
                {!item && (
                    <dl className="catalog-fields catalog-field-row">
                        <dt className="font-semibold">Записей в группе</dt>
                        <dd className="catalog-field border">{selected.itemCount}</dd>
                    </dl>
                )}
            </ScrollPanel>
        </section>
    )
}

function BearingDetails({
    item,
    nodes,
    items,
}: {
    item: CatalogItemBase
    nodes: CatalogNode[]
    items: CatalogItemBase[] | undefined
}) {
    const path = catalogNodePath(nodes, String(item.id))
    const firm = path[0]
    const parentId = item.parent_id
    const parentTypeId =
        firm &&
        parentId !== null &&
        catalogNodePath(nodes, bearingFolderNodeId(parentId)).length === 0
            ? catalogNodePath(firm.children, `bearing-type:${parentId}`).at(-1)?.bearingTypeId
            : undefined
    const initialTypeId = path.at(-2)?.bearingTypeId ?? parentTypeId
    return (
        <section aria-label="Свойства записи справочника" className="h-full min-h-0 p-4">
            <BearingForm
                catalogId={item.catalog_id}
                selected={item}
                firms={nodes}
                items={items}
                initialFirmId={firm?.bearingCategoryId}
                initialTypeId={initialTypeId}
                parentTypeId={parentTypeId}
            />
        </section>
    )
}
