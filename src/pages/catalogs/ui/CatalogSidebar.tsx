import {useMemo, type ReactElement} from 'react'

import type {CatalogItem} from '@/entities/catalog'
import {
    CatalogSearchInput,
    DiagnosticParameterFilters,
    useDiagnosticParameterFilters,
    type useCatalogsTree,
    type CatalogNode,
    type CatalogTreeTab,
} from '@/features/catalog-tree'
import {ScrollPanel} from '@/shared/ui/scroll-area'
import {SegmentedControl} from '@/shared/ui/segmented-control'

import type {useBearingTree} from '../hooks/useBearingTree'
import {catalogNodePath} from '../model/catalog-details'
import {filterCatalogNodes} from '../model/catalog-search'
import {BearingAnalogSearch} from './BearingAnalogSearch'
import {CatalogTree} from './CatalogTree'

/** Показывает поиск, фильтры и отфильтрованное дерево справочника. */
export function CatalogSidebar({
    tab,
    tree,
    nodeById,
    selectedId,
    onSelect,
    renderBearingMenu,
    onCreateFromExample,
    filterStorageKey,
    bearingSelectionDisabled,
    bearing,
    search,
    setSearch,
}: {
    tab: CatalogTreeTab
    tree: ReturnType<typeof useCatalogsTree>
    nodeById: Map<string, CatalogNode>
    selectedId: string | null
    onSelect: (node: CatalogNode, source?: 'analog') => void
    renderBearingMenu?: (node: CatalogNode, row: ReactElement) => ReactElement
    onCreateFromExample?: (item: CatalogItem) => void
    filterStorageKey?: string
    bearingSelectionDisabled: boolean
    bearing: ReturnType<typeof useBearingTree>
    search: string
    setSearch: (search: string) => void
}) {
    const query = search.trim().toLocaleLowerCase('ru')
    const diagnostic = tab === 'diagnostic-params'
    const bearingItemsLoaded = tree.bearingItems !== undefined
    const searchLabel = diagnostic
        ? 'Поиск по диагностическим параметрам'
        : tab === 'repair-works'
          ? 'Поиск по рекомендациям'
          : undefined
    const filters = useDiagnosticParameterFilters(
        tree.diagnosticItems ?? [],
        diagnostic ? filterStorageKey : undefined,
    )
    const nodes =
        diagnostic && filters.active
            ? tree.nodes.filter((node) => node.item && filters.matches(node.item.id))
            : tree.nodes
    const filtered =
        tab === 'bearings' ? bearing.filtered : query ? filterCatalogNodes(nodes, query) : nodes
    const selectedWorkAncestors = useMemo(
        () =>
            tab === 'repair-works'
                ? catalogNodePath(tree.nodes, selectedId)
                      .slice(0, -1)
                      .map(({id}) => id)
                : undefined,
        [selectedId, tab, tree.nodes],
    )
    return (
        <>
            <div className="flex shrink-0 flex-wrap gap-2 p-2">
                <div className="min-w-0 flex-[1_1_6.75rem]">
                    <CatalogSearchInput
                        label={searchLabel ?? 'Поиск по справочнику'}
                        clearable={searchLabel !== undefined}
                        value={search}
                        onChange={setSearch}
                    />
                </div>
                {tab === 'bearings' && tree.catalogId !== null && (
                    <BearingAnalogSearch
                        disabled={
                            bearingSelectionDisabled ||
                            !bearingItemsLoaded ||
                            tree.state === 'loading' ||
                            tree.state === 'error'
                        }
                        firms={bearing.firms}
                        onSelect={(node) => onSelect(node, 'analog')}
                    />
                )}
            </div>
            {tab === 'bearings' && (
                <SegmentedControl
                    aria-label="Класс подшипников"
                    className="@container shrink-0 px-2 pb-2"
                    listClassName="flex-wrap justify-start group-data-[orientation=horizontal]/tabs:h-auto @max-[12.5rem]:gap-1 @max-[12.5rem]:rounded-lg @max-[12.5rem]:bg-transparent @max-[12.5rem]:[&>button]:h-7 @max-[12.5rem]:[&>button]:text-sm @max-[12.5rem]:[&>button[data-state=inactive]]:bg-gray-5"
                    value={bearing.kind}
                    onValueChange={bearing.setKind}
                    options={[
                        {value: 'rolling', label: 'Качения'},
                        {value: 'slide', label: 'Скольжения'},
                    ]}
                />
            )}
            {diagnostic && (
                <div className="shrink-0 px-2 pb-2">
                    <DiagnosticParameterFilters
                        filters={filters}
                        canReset={Boolean(query) || filters.active}
                        onReset={() => {
                            setSearch('')
                            filters.reset()
                        }}
                    />
                </div>
            )}
            <ScrollPanel>
                {tree.showingConfirmedBearingCategories && (
                    <output className="text-ink-muted block p-3 text-sm">
                        Список фирм загружен не полностью.
                    </output>
                )}
                <CatalogTree
                    tab={tab}
                    state={filters.loading && !filtered.length ? 'loading' : tree.state}
                    bearingItemsLoaded={bearingItemsLoaded}
                    filtered={filtered}
                    searching={Boolean(query) || filters.active}
                    nodeById={nodeById}
                    selectedId={selectedId}
                    expandOnChange={selectedWorkAncestors ?? bearing.expandedPath}
                    onSelect={onSelect}
                    renderBearingMenu={renderBearingMenu}
                    onCreateFromExample={onCreateFromExample}
                />
            </ScrollPanel>
        </>
    )
}
