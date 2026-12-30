import {Search} from 'lucide-react'
import {useEffect, useRef, useState, type ReactNode} from 'react'
import {useLocation, useNavigate} from 'react-router'

import {paths, databaseAggregateUrl} from '@/shared/config/routes'
import {Input} from '@/shared/ui/input'
import {ScrollArea} from '@/shared/ui/scroll-area'
import {SectionTabsList, SectionTabsTrigger, Tabs} from '@/shared/ui/tabs'

import type {useEquipmentTree} from '../hooks/useEquipmentTree'
import {useUnitTreeDrag} from '../hooks/useUnitTreeDrag'
import type {TreeItemMove} from '../utils/tree-item-move'
import type {UnitTreeDragSource, UnitTreeDrop} from '../utils/unit-tree-move'
import {EquipmentBranch} from './EquipmentBranch'
import {StandardContextActions} from './StandardContextActions'

type Props = {
    tree: ReturnType<typeof useEquipmentTree>
    toolbar?: ReactNode
    renderUnitActions?: (id: string, parentId: string | null) => ReactNode
    renderPlacementActions?: (id: string) => ReactNode
    protectedDraft?: boolean
    onMoveItem?: TreeItemMove
    onMoveUnit?: (source: UnitTreeDragSource, drop: UnitTreeDrop) => void
}
export function EquipmentPanel({
    tree,
    toolbar,
    renderUnitActions,
    renderPlacementActions,
    protectedDraft,
    onMoveUnit,
    onMoveItem,
}: Props) {
    const navigate = useNavigate()
    const location = useLocation()
    const showTabs = location.pathname === paths.database
    const unitDrag = useUnitTreeDrag(tree.tab, onMoveUnit, onMoveItem)
    const panelRef = useRef<HTMLDivElement>(null)
    const [missingRestoredNode, setMissingRestoredNode] = useState(false)
    const canRestore =
        location.state?.restoringWorkspace &&
        tree.state !== 'loading' &&
        tree.state !== 'error' &&
        tree.state !== 'partial'
    const nodeKey = tree.tab === 'standards' ? 'referenceNode' : 'node'
    const requested = new URLSearchParams(location.search).get(nodeKey)
    if (canRestore && requested && !tree.selected && !missingRestoredNode) {
        setMissingRestoredNode(true)
    }
    useEffect(() => {
        if (!canRestore) return
        const params = new URLSearchParams(location.search)
        if (requested && tree.selected) {
            panelRef.current
                ?.querySelector('[aria-current="true"]')
                ?.scrollIntoView({block: 'nearest'})
        } else if (requested) {
            params.delete(nodeKey)
        }
        const search = params.toString()
        void navigate(
            {pathname: location.pathname, search: search ? '?' + search : ''},
            {replace: true, state: null},
        )
    }, [
        canRestore,
        location.pathname,
        location.search,
        navigate,
        nodeKey,
        requested,
        tree.selected,
    ])
    return (
        <aside
            aria-label="Дерево оборудования"
            className="border-gray-10 flex w-full shrink-0 flex-col border-b select-none sm:h-full sm:border-b-0"
        >
            {toolbar}
            {showTabs && (
                <Tabs
                    value={tree.tab}
                    onValueChange={(value) => {
                        if (value === 'aggregates' || value === 'standards') tree.setTab(value)
                    }}
                    className="mx-1 my-1 shrink-0"
                >
                    <SectionTabsList aria-label="Дерево оборудования">
                        {(['aggregates', 'standards'] as const).map((tab) => (
                            <SectionTabsTrigger
                                value={tab}
                                id={'equipment-tab-' + tab}
                                aria-controls="equipment-tree-panel"
                                key={tab}
                            >
                                {tab === 'aggregates' ? 'Агрегаты' : 'Эталоны'}
                            </SectionTabsTrigger>
                        ))}
                    </SectionTabsList>
                </Tabs>
            )}
            <div className={`relative mx-1 mb-2 ${showTabs ? '' : 'mt-2'}`}>
                <Input
                    aria-label={tree.tab === 'standards' ? 'Поиск эталонов' : 'Поиск оборудования'}
                    placeholder="Поиск"
                    value={tree.search}
                    onChange={(event) => tree.setSearch(event.target.value)}
                    className="rounded-sm pr-7"
                />
                <Search
                    aria-hidden="true"
                    className="text-icon pointer-events-none absolute top-1.5 right-2 size-5"
                />
            </div>
            <ScrollArea
                ref={panelRef}
                onDragOver={unitDrag ? (event) => unitDrag.over(event, null) : undefined}
                onDrop={unitDrag ? (event) => unitDrag.drop(event, null) : undefined}
                role={showTabs ? 'tabpanel' : 'region'}
                id="equipment-tree-panel"
                aria-labelledby={showTabs ? 'equipment-tab-' + tree.tab : undefined}
                aria-label={showTabs ? undefined : 'Дерево агрегатов'}
                className="min-h-0 flex-1 pb-3"
                aria-busy={tree.state === 'loading'}
            >
                {missingRestoredNode && (
                    <output className="block p-3 text-sm">
                        Сохранённый объект не найден или недоступен.
                    </output>
                )}
                {tree.state === 'loading' && (
                    <output className="p-3 text-sm">
                        {tree.tab === 'standards' ? 'Загрузка эталонов…' : 'Загрузка оборудования…'}
                    </output>
                )}
                {tree.state === 'error' && (
                    <p role="alert" className="p-3 text-sm">
                        {tree.tab === 'standards'
                            ? 'Не удалось загрузить эталоны.'
                            : 'Не удалось загрузить оборудование.'}
                    </p>
                )}
                {tree.state === 'partial' && (
                    <output className="p-3 text-xs">
                        Часть данных недоступна или имеет нарушенную иерархию.
                    </output>
                )}
                {(tree.state === 'error' || tree.state === 'partial') && (
                    <button
                        type="button"
                        className="text-link mx-3 mb-3 text-sm underline"
                        onClick={tree.retry}
                    >
                        Повторить загрузку
                    </button>
                )}
                {tree.state === 'empty' && (
                    <output className="p-3 text-sm">
                        {tree.tab === 'standards'
                            ? 'Эталоны отсутствуют.'
                            : 'Оборудование отсутствует.'}
                    </output>
                )}
                {tree.state !== 'loading' && (
                    <EquipmentBranch
                        nodes={tree.nodes}
                        unitDrag={unitDrag}
                        selectedId={tree.selected?.id ?? null}
                        expanded={tree.expanded}
                        searching={!!tree.search.trim()}
                        onSelect={tree.select}
                        onToggle={tree.toggle}
                        renderStandardActions={
                            showTabs &&
                            tree.tab === 'standards' &&
                            (tree.state === 'ready' || tree.state === 'partial')
                                ? (node) => (
                                      <StandardContextActions
                                          nodeId={node.id}
                                          parentId={node.parentId}
                                          revision={node.revision}
                                          kind={node.kind}
                                          name={node.name}
                                          refresh={tree.retry}
                                          protectedDraft={protectedDraft}
                                          selected={tree.selected?.id === node.id}
                                          onCreate={(id) => {
                                              if (id && !protectedDraft) tree.select(id, true)
                                              if (!tree.expanded.has(node.id)) tree.toggle(node.id)
                                          }}
                                      />
                                  )
                                : undefined
                        }
                        showDiagnosticLevels={tree.tab === 'aggregates'}
                        renderUnitActions={
                            showTabs && tree.tab === 'aggregates' ? renderUnitActions : undefined
                        }
                        renderPlacementActions={
                            showTabs && tree.tab === 'aggregates'
                                ? renderPlacementActions
                                : undefined
                        }
                        onProperties={
                            showTabs && tree.tab === 'aggregates'
                                ? (id) => {
                                      void navigate(databaseAggregateUrl(id, location.search))
                                  }
                                : undefined
                        }
                    />
                )}
                {tree.state === 'ready' && !tree.nodes.length && (
                    <output className="p-3 text-sm">Ничего не найдено.</output>
                )}
            </ScrollArea>
        </aside>
    )
}
