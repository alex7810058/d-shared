import type {ReactElement} from 'react'

import type {CatalogItem} from '@/entities/catalog'
import type {CatalogNode, CatalogTreeTab, useCatalogsTree} from '@/features/catalog-tree'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {AppTree, type AppTreeItem} from '@/widgets/app-tree'

import {catalogBranchIds} from '../model/catalog-search'
import {DiagnosticParameterRowMenu} from './DiagnosticParameterRowMenu'

/** Приводит узел каталога к элементу общего AppTree. */
function toAppTreeItem(node: CatalogNode): AppTreeItem {
    return {
        id: node.id,
        href: node.id,
        label: node.name,
        kind: node.kind,
        children: node.children.length > 0 ? node.children.map(toAppTreeItem) : undefined,
    }
}

/** Отображает узлы справочника, действия над ними и состояния загрузки. */
export function CatalogTree({
    tab,
    state,
    bearingItemsLoaded,
    filtered,
    searching,
    nodeById,
    selectedId,
    expandOnChange,
    onSelect,
    renderBearingMenu,
    onCreateFromExample,
}: {
    tab: CatalogTreeTab
    state: ReturnType<typeof useCatalogsTree>['state']
    bearingItemsLoaded: boolean
    filtered: CatalogNode[]
    searching: boolean
    nodeById: Map<string, CatalogNode>
    selectedId: string | null
    expandOnChange?: string[]
    onSelect: (node: CatalogNode) => void
    renderBearingMenu?: (node: CatalogNode, row: ReactElement) => ReactElement
    onCreateFromExample?: (item: CatalogItem) => void
}) {
    if (state === 'loading') {
        return <output className="block p-3 text-sm">Загрузка справочника…</output>
    }
    if (state === 'error') {
        return (
            <p role="alert" className="p-3 text-sm">
                Не удалось загрузить справочник.
            </p>
        )
    }
    if (state === 'empty') {
        return <p className="text-ink-muted p-3 text-sm">Справочник пуст.</p>
    }

    if (searching && !filtered.length) {
        return <output className="text-ink-muted block p-3 text-sm">Ничего не найдено.</output>
    }

    return (
        <>
            {bearingItemsLoaded && !filtered.some((firm) => firm.children.length) && (
                <output className="text-ink-muted block p-3 text-sm">
                    {searching
                        ? 'По этому запросу нет моделей выбранного класса.'
                        : 'В этом классе пока нет моделей.'}
                </output>
            )}
            <AppTree
                items={filtered.map(toAppTreeItem)}
                variant="catalog"
                expandOnChange={expandOnChange}
                forceExpanded={searching ? catalogBranchIds(filtered) : undefined}
                itemContent={(item) => {
                    const node = nodeById.get(item.href)
                    const row = (
                        <Button
                            type="button"
                            variant="ghost"
                            aria-current={item.href === selectedId ? true : undefined}
                            title={item.label}
                            className={cn(
                                'block h-auto min-h-8! w-full rounded-none py-1 pr-2 pl-2.5 text-left text-black hover:bg-transparent hover:text-black',
                                item.kind === 'folder' ? 'font-semibold' : 'font-normal',
                                tab === 'repair-works' ? 'whitespace-normal' : 'truncate',
                            )}
                            onClick={() => {
                                if (node) onSelect(node)
                            }}
                        >
                            {item.label}
                        </Button>
                    )
                    if (node && renderBearingMenu) return renderBearingMenu(node, row)
                    const parameter = node?.item
                    if (!onCreateFromExample || !parameter || !('catalog_category_id' in parameter))
                        return row
                    return (
                        <DiagnosticParameterRowMenu onCopy={() => onCreateFromExample(parameter)}>
                            {row}
                        </DiagnosticParameterRowMenu>
                    )
                }}
                isActive={(item) => item.href === selectedId}
                storageKey={`catalogs-tree:${tab}`}
            />
        </>
    )
}
