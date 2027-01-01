import {ChevronRight, Search} from 'lucide-react'
import {useState} from 'react'

import type {Catalog, CatalogCategory, CatalogItem} from '@/entities/catalog'
import {CatalogSearchInput, useCatalogFilter} from '@/features/catalog-tree'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/shared/ui/collapsible'
import {Input} from '@/shared/ui/input'
import {ScrollPanel} from '@/shared/ui/scroll-area'
import {SegmentedControl} from '@/shared/ui/segmented-control'

import type {CardQuery} from '../hooks/useDefectLifecycle'
import {initialDefectFields} from '../model/defect-preview'
import {DefectToolbar} from './DefectToolbar'

const rowClass = 'flex items-center rounded-md hover:bg-accent-10 in-catalogs:rounded-none'
const selectedRowClass = 'bg-blue-20 hover:bg-blue-20'
const rowButtonClass =
    'block h-auto min-w-0 flex-1 rounded-none px-2 py-1 text-left font-normal whitespace-normal hover:bg-transparent hover:text-current in-catalogs:truncate in-catalogs:pl-2.5'
const branchClass =
    'ml-3.75 border-l border-[#ddd] pl-2.5 in-catalogs:ml-0 in-catalogs:border-0 in-catalogs:pl-4'

export function DefectBrowserTree({
    card,
    onDeleted,
    catalogs,
    categories,
    items,
    selectedId,
    selectedGroupIndex,
    selectedGroupDetails,
    onSelect,
    parameters,
    onSelectGroup,
    filterStorageKey,
    layout,
}: {
    card: CardQuery
    onDeleted?: () => void
    catalogs: Catalog[]
    categories: CatalogCategory[]
    items: CatalogItem[]
    selectedId?: number
    selectedGroupIndex?: number
    selectedGroupDetails?: CatalogItem['details']
    onSelect: (id: number) => void
    parameters: CatalogItem[]
    onSelectGroup: (id: number, index: number, details: CatalogItem['details']) => void
    filterStorageKey?: string
    layout?: 'catalogs'
}) {
    const [typeOverride, setType] = useCatalogFilter(filterStorageKey && `${filterStorageKey}.type`)
    const [search, setSearch] = useCatalogFilter(filterStorageKey && `${filterStorageKey}.search`)
    const selectedItem = items.find((item) => item.id === selectedId)
    const selectedCatalog = catalogs.find((catalog) => catalog.id === selectedItem?.catalog_id)
    const type =
        typeOverride === 'main' || typeOverride === 'extra'
            ? typeOverride
            : selectedCatalog?.cid?.endsWith('_DS_EXTRA')
              ? 'extra'
              : 'main'
    const catalogIds = new Set(
        catalogs
            .filter(
                (catalog) =>
                    catalog.type === 'diag_state' &&
                    catalog.cid?.endsWith(type === 'main' ? '_DS_MAIN' : '_DS_EXTRA'),
            )
            .map((catalog) => catalog.id),
    )
    const visibleCategories = categories
        .filter((category) => !category.deleted_at && catalogIds.has(category.catalog_id))
        .sort((a, b) => a.order_index - b.order_index)
    const needle = search.trim().toLocaleLowerCase()
    const visibleItems = items.filter((item) => catalogIds.has(item.catalog_id) && !item.deleted_at)
    const categoryAncestors = new Set<number>()
    const itemAncestors = new Set<number>()
    const seenAncestors = new Set<number>()
    let parentId = selectedItem?.parent_id ?? selectedItem?.catalog_category_id ?? null
    while (parentId !== null && !seenAncestors.has(parentId)) {
        seenAncestors.add(parentId)
        const category = visibleCategories.find((row) => row.id === parentId)
        if (category) {
            categoryAncestors.add(parentId)
            parentId = category.parent_id
        } else {
            const parent = visibleItems.find((row) => row.id === parentId)
            if (!parent) break
            itemAncestors.add(parentId)
            parentId = parent.parent_id ?? parent.catalog_category_id
        }
    }
    // У свёрнутого узла дочерние строки не смонтированы, даже если прошли фильтр.
    const [selectedRow, setSelectedRow] = useState<HTMLButtonElement | null>(null)
    function renderItem(item: CatalogItem, seen = new Set<number>()): React.ReactNode {
        if (seen.has(item.id)) return null
        const nextSeen = new Set([...seen, item.id])
        const childItems = visibleItems
            .filter(
                (child) =>
                    child.parent_id === item.id &&
                    !visibleCategories.some((category) => category.id === child.parent_id),
            )
            .sort((a, b) => a.order_index - b.order_index)
            .map((child) => renderItem(child, nextSeen))
            .filter(Boolean)
        const groups = initialDefectFields(item)
            .associations.flatMap((group, index) => {
                const ciid = group.locators[0]?.referenceParameterCiid
                const name =
                    group.locators[0]?.referenceParameterName ||
                    parameters.find(
                        (parameter) => (parameter.ciid ?? String(parameter.id)) === ciid,
                    )?.name ||
                    ciid ||
                    `Группа ${index + 1}`
                return [{index, name}]
            })
            .filter(
                (group) =>
                    !needle ||
                    group.name.toLocaleLowerCase().includes(needle) ||
                    item.name.toLocaleLowerCase().includes(needle),
            )
        if (
            needle &&
            !item.name.toLocaleLowerCase().includes(needle) &&
            !groups.length &&
            !childItems.length
        )
            return null
        const selected = selectedId === item.id && selectedGroupIndex === undefined
        return (
            <Collapsible
                key={`item-${item.id}-${needle}`}
                defaultOpen={!!needle || itemAncestors.has(item.id)}
            >
                <div className={cn(rowClass, selected && selectedRowClass)}>
                    {groups.length > 0 || childItems.length > 0 ? (
                        <CollapsibleTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Раскрыть ${item.name}`}
                                className="group in-catalogs:size-6 size-8 shrink-0 rounded-none p-0 hover:bg-transparent hover:text-current"
                            >
                                <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
                            </Button>
                        </CollapsibleTrigger>
                    ) : (
                        <span aria-hidden="true" className="in-catalogs:w-6 w-2 shrink-0" />
                    )}
                    <Button
                        ref={selected ? setSelectedRow : undefined}
                        variant="ghost"
                        onClick={() => onSelect(item.id)}
                        aria-current={selected || undefined}
                        title={item.name}
                        className={rowButtonClass}
                    >
                        {item.name}
                    </Button>
                </div>
                <CollapsibleContent className={branchClass}>
                    {childItems}
                    {groups.map((group) => {
                        const active = selectedId === item.id && selectedGroupIndex === group.index
                        return (
                            <div
                                key={group.index}
                                className={cn(rowClass, active && selectedRowClass)}
                            >
                                <Button
                                    ref={active ? setSelectedRow : undefined}
                                    variant="ghost"
                                    aria-current={active || undefined}
                                    title={group.name}
                                    className={rowButtonClass}
                                    onClick={() =>
                                        onSelectGroup(item.id, group.index, item.details)
                                    }
                                >
                                    {group.name}
                                </Button>
                            </div>
                        )
                    })}
                </CollapsibleContent>
            </Collapsible>
        )
    }
    function tree(
        parent: number | null,
        seen = new Set<number>(),
    ): {order: number; key: string; node: React.JSX.Element}[] {
        return visibleCategories
            .filter(
                (category) =>
                    !seen.has(category.id) &&
                    (category.parent_id === parent ||
                        (parent === null &&
                            category.parent_id !== null &&
                            !visibleCategories.some(
                                (candidate) => candidate.id === category.parent_id,
                            ))),
            )
            .map((category) => {
                const nextSeen = new Set([...seen, category.id])
                const children = tree(category.id, nextSeen)
                const rows = visibleItems
                    .filter((item) => (item.parent_id ?? item.catalog_category_id) === category.id)
                    .map((item) => ({
                        order: item.order_index,
                        key: `item-${item.id}`,
                        node: renderItem(item),
                    }))
                    .filter((row) => row.node)
                if (
                    needle &&
                    !rows.length &&
                    !children.length &&
                    !category.name.toLocaleLowerCase().includes(needle)
                )
                    return null
                const node = (
                    <Collapsible
                        key={`${category.id}-${needle}-${categoryAncestors.has(category.id)}`}
                        defaultOpen={!!needle || categoryAncestors.has(category.id)}
                    >
                        <CollapsibleTrigger asChild>
                            <Button
                                variant="ghost"
                                className={cn(
                                    rowClass,
                                    'group in-catalogs:font-semibold h-auto w-full justify-start gap-0 px-0 py-1 text-left font-normal whitespace-normal hover:text-current',
                                )}
                            >
                                <ChevronRight className="in-catalogs:mx-1 mx-2 size-4 shrink-0 transition-transform group-data-[state=open]:rotate-90" />
                                {category.name}
                            </Button>
                        </CollapsibleTrigger>
                        <CollapsibleContent className={branchClass}>
                            {[...rows, ...children]
                                .sort((a, b) => a.order - b.order)
                                .map((child) => child.node)}
                        </CollapsibleContent>
                    </Collapsible>
                )
                return {order: category.order_index, key: `category-${category.id}`, node}
            })
            .filter(
                (node): node is {order: number; key: string; node: React.JSX.Element} =>
                    node !== null,
            )
    }
    const ungrouped = visibleItems.filter(
        (item) =>
            !visibleCategories.some(
                (category) => category.id === (item.parent_id ?? item.catalog_category_id),
            ) &&
            !visibleItems.some((parent) => parent.id === item.parent_id && parent.id !== item.id),
    )
    const visibleRows = [
        ...tree(null),
        ...ungrouped.map((item) => ({
            order: item.order_index,
            node: renderItem(item),
        })),
    ]
        .sort((a, b) => a.order - b.order)
        .flatMap(({node}) => (node ? [node] : []))
    return (
        <aside
            aria-label="Дерево каталога"
            className="in-catalogs:p-0 in-catalogs:text-black flex h-full min-h-0 flex-col overflow-hidden bg-white px-1 py-3"
        >
            <div className="in-catalogs:m-0 in-catalogs:p-2 mx-1 mb-2 shrink-0 space-y-2">
                {layout === 'catalogs' && onDeleted && (
                    <DefectToolbar
                        key={selectedId}
                        categories={visibleCategories}
                        alternative={type === 'extra'}
                        card={card}
                        selected={selectedRow !== null}
                        selectedGroupDetails={selectedGroupDetails}
                        groupIndex={selectedGroupIndex}
                        onSelect={onSelect}
                        onDeleted={onDeleted}
                        onCreated={(id) => {
                            setSearch('')
                            onSelect(id)
                        }}
                    />
                )}
                {layout === 'catalogs' ? (
                    <CatalogSearchInput
                        label="Поиск по дефектам"
                        clearable
                        value={search}
                        onChange={setSearch}
                    />
                ) : (
                    <div className="relative">
                        <Input
                            aria-label="Поиск по дефектам"
                            placeholder="Поиск"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="rounded-sm pr-7"
                        />
                        <Search
                            aria-hidden="true"
                            className="text-icon pointer-events-none absolute top-1.5 right-2 size-5"
                        />
                    </div>
                )}
                <SegmentedControl
                    className="in-catalogs:@container"
                    listClassName="in-catalogs:group-data-[orientation=horizontal]/tabs:h-auto in-catalogs:flex-wrap in-catalogs:justify-start in-catalogs:gap-1 in-catalogs:rounded-lg in-catalogs:bg-transparent in-catalogs:[&>button]:h-7 in-catalogs:[&>button]:text-sm in-catalogs:[&>button[data-state=inactive]]:bg-gray-5 in-catalogs:@min-[16rem]:rounded-full in-catalogs:@min-[16rem]:bg-gray-5 in-catalogs:@min-[16rem]:[&>button]:text-base"
                    aria-label="Тип дефектов"
                    value={type}
                    onValueChange={setType}
                    options={[
                        {value: 'main', label: 'Основные'},
                        {value: 'extra', label: 'Дополнительные'},
                    ]}
                />
            </div>
            {layout === 'catalogs' ? (
                <ScrollPanel aria-label="Дефекты">
                    {visibleRows.length === 0 ? (
                        <output className="text-muted-foreground block p-3 text-sm">
                            {needle ? 'Ничего не найдено.' : 'В этой группе нет дефектов.'}
                        </output>
                    ) : (
                        visibleRows
                    )}
                </ScrollPanel>
            ) : (
                <div
                    aria-label="Дефекты"
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
                >
                    {visibleRows}
                </div>
            )}
        </aside>
    )
}
