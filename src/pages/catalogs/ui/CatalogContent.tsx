import {useIsMutating} from '@tanstack/react-query'
import {useEffect, useState} from 'react'

import {
    bearingFolderNodeId,
    repairNodeId,
    useCatalogFilter,
    useCatalogsTree,
    type CatalogNode,
    type CatalogTreeTab,
} from '@/features/catalog-tree'
import {nextRepairWork, RepairWorkForm} from '@/features/repair-work-editor'
import {queryKeys} from '@/shared/api'
import {ResizableHandle, ResizablePanel, ResizablePanelGroup} from '@/shared/ui/resizable'

import {useBearingCreation} from '../hooks/useBearingCreation'
import {useBearingTree} from '../hooks/useBearingTree'
import {useDiagnosticParameterEditor} from '../hooks/useDiagnosticParameterEditor'
import {catalogNodePath} from '../model/catalog-details'
import {collectNodes} from '../utils/utils'
import {BearingCreation} from './BearingCreation'
import {BearingDeleteDialog} from './BearingDeleteDialog'
import {BearingRowMenu} from './BearingRowMenu'
import {CatalogDetails} from './CatalogDetails'
import {CatalogSidebar} from './CatalogSidebar'
import {CatalogToolbar} from './CatalogToolbar'
import {DiagnosticParameterForm} from './DiagnosticParameterForm'

/** Связывает дерево, выбор записи и формы активного справочника. */
export function CatalogContent({
    tab,
    selectedId,
    hasExplicitSelection,
    onSelect,
    onSelectId,
    onSelectBearingAnalog,
    onSelectionResolved,
    onRepairWorkCreated,
    filterStorageKey,
}: {
    tab: CatalogTreeTab
    selectedId: string | null
    hasExplicitSelection: boolean
    onSelect: (node: CatalogNode | null) => void
    onSelectId: (id: string) => void
    onSelectBearingAnalog: (id: string, sourceModelId?: string) => Promise<void>
    onSelectionResolved: () => void
    onRepairWorkCreated: (code: string) => void
    filterStorageKey?: string
}) {
    const [creatingRepairWork, setCreatingRepairWork] = useState(false)
    const [deleting, setDeleting] = useState<CatalogNode | null>(null)
    const tree = useCatalogsTree(tab)
    const [search, setSearch] = useCatalogFilter(filterStorageKey && `${filterStorageKey}.search`)
    const bearing = useBearingTree(
        tab === 'bearings' ? tree.nodes : undefined,
        selectedId,
        search.trim().toLocaleLowerCase('ru'),
        setSearch,
    )
    const diagnostic = tab === 'diagnostic-params'
    const parameters = diagnostic
        ? tree.nodes.flatMap(({item}) => (item && 'catalog_category_id' in item ? [item] : []))
        : []
    const parameterEditor = useDiagnosticParameterEditor(
        diagnostic && tree.catalogId !== null,
        onSelectId,
    )
    const nodeById = collectNodes(tree.nodes)
    const selected = selectedId
        ? (nodeById.get(selectedId) ??
          (tab === 'bearings' ? nodeById.get(bearingFolderNodeId(Number(selectedId))) : undefined))
        : undefined
    const creation = useBearingCreation({
        nodes: tree.nodes,
        nodeById,
        selected,
        kind: bearing.kind,
        readBearingNodes: tree.readBearingNodes,
        reveal: bearing.reveal,
        onSelectId,
    })
    const {draft, renamingFirm} = creation
    useEffect(() => {
        if (selected) onSelectionResolved()
    }, [selected, onSelectionResolved])
    const selectedItem = selected?.item
    const selectedParameter =
        diagnostic && selectedItem && 'catalog_category_id' in selectedItem ? selectedItem : null
    const showParameterActions = diagnostic && parameterEditor.canCreate
    const repairWorkRoot = tree.canEditCatalog ? tree.repairWorkRoot : undefined
    const savingRepairWork = useIsMutating({mutationKey: queryKeys.catalogs.saveRepairWork}) > 0
    const savingBearing = useIsMutating({mutationKey: queryKeys.catalogs.updateBearing}) > 0
    const catalogId = tab === 'bearings' ? tree.catalogId : null
    const path = catalogId === null ? [] : catalogNodePath(tree.nodes, selected?.id ?? null)
    const canDeleteBearing = !draft && !savingBearing && !renamingFirm
    const bearingItemsLoaded = tree.bearingItems !== undefined

    function revealRepairWork(code: string) {
        setSearch('')
        onRepairWorkCreated(code)
    }

    function firmModelCount(nodeId: string | undefined) {
        const firm = bearing.firms.find((firm) => firm.id === nodeId)
        if (!firm) return undefined
        return bearingItemsLoaded ? firm.itemCount : null
    }

    const selectedFirmTotal = firmModelCount(selected?.id)
    const bearingFirm =
        catalogId !== null && selectedFirmTotal !== undefined
            ? {
                  catalogId,
                  total: selectedFirmTotal,
                  filtered:
                      bearing.filtered.find(({id}) => id === selected?.id)?.children.length ?? 0,
              }
            : undefined

    return (
        <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel
                defaultSize="20%"
                minSize={160}
                maxSize={500}
                groupResizeBehavior="preserve-pixel-size"
                className="z-10 shadow-lg"
                style={{overflow: 'hidden'}}
            >
                <aside
                    aria-label="Дерево справочника"
                    className="flex h-full min-h-0 flex-col overflow-hidden bg-white text-black"
                >
                    <CatalogToolbar
                        bearing={
                            catalogId !== null
                                ? {
                                      addMenuOpen: creation.addMenuOpen,
                                      onAddMenuOpenChange: creation.setAddMenuOpen,
                                      addingDisabled: renamingFirm,
                                      addingModelDisabled:
                                          !bearingItemsLoaded || !tree.nodes.length,
                                      deletingDisabled: !selected || !canDeleteBearing,
                                      onAddFirm: creation.addFirm,
                                      onAddBearing: () => creation.addBearing(),
                                      onDelete: () => setDeleting(selected ?? null),
                                  }
                                : undefined
                        }
                        diagnostic={
                            showParameterActions
                                ? {
                                      pending: parameterEditor.pending,
                                      onCreate: () =>
                                          parameterEditor.open({
                                              mode: 'new',
                                              selected: selectedParameter,
                                          }),
                                      onCopy: selectedParameter
                                          ? () =>
                                                parameterEditor.open({
                                                    mode: 'copy',
                                                    item: selectedParameter,
                                                })
                                          : undefined,
                                  }
                                : undefined
                        }
                        repairWork={
                            tab === 'repair-works' && tree.canEditCatalog
                                ? {
                                      items: tree.repairItems ?? [],
                                      item:
                                          !creatingRepairWork &&
                                          selectedItem &&
                                          'catalog_category_id' in selectedItem
                                              ? selectedItem
                                              : undefined,
                                      onDeleted: (item) => {
                                          setSearch('')
                                          onSelect(nextRepairWork(tree.nodes, item.ciid ?? ''))
                                      },
                                      pending: savingRepairWork,
                                      onCreate: repairWorkRoot
                                          ? () => setCreatingRepairWork(true)
                                          : undefined,
                                  }
                                : undefined
                        }
                    />
                    <CatalogSidebar
                        key={tab}
                        tab={tab}
                        filterStorageKey={filterStorageKey}
                        bearingSelectionDisabled={renamingFirm}
                        bearing={bearing}
                        search={search}
                        setSearch={setSearch}
                        tree={tree}
                        nodeById={nodeById}
                        selectedId={selected?.id ?? selectedId}
                        onSelect={(node, source) => {
                            if (
                                parameterEditor.pending ||
                                (catalogId !== null && renamingFirm) ||
                                (tab === 'repair-works' && savingRepairWork)
                            )
                                return
                            parameterEditor.close()
                            creation.close()
                            setCreatingRepairWork(false)
                            if (source === 'analog') {
                                bearing.reveal(node.id)
                                void onSelectBearingAnalog(
                                    node.id,
                                    selected?.item ? selected.id : undefined,
                                )
                            } else onSelect(node)
                        }}
                        renderBearingMenu={
                            catalogId === null
                                ? undefined
                                : (node, row) => (
                                      <BearingRowMenu
                                          firmActions={
                                              node.kind === 'folder'
                                                  ? {
                                                        addBearing: bearingItemsLoaded
                                                            ? () => creation.addBearing(node)
                                                            : undefined,
                                                        edit: () => creation.editFirm(node),
                                                    }
                                                  : undefined
                                          }
                                          onCopy={
                                              node.kind === 'item'
                                                  ? () => creation.copyBearing(node)
                                                  : undefined
                                          }
                                          canOpenForm={!renamingFirm}
                                          canDelete={canDeleteBearing}
                                          onDelete={() => setDeleting(node)}
                                      >
                                          {row}
                                      </BearingRowMenu>
                                  )
                        }
                        onCreateFromExample={
                            parameterEditor.canCreate && !parameterEditor.pending
                                ? (item) => parameterEditor.open({mode: 'copy', item})
                                : undefined
                        }
                    />
                </aside>
            </ResizablePanel>
            <ResizableHandle
                aria-label="Ширина дерева справочника"
                className="hover:bg-gray-30 z-20 bg-transparent"
            />
            <ResizablePanel minSize="30%" className="relative p-2" style={{overflow: 'clip'}}>
                {parameterEditor.editor ? (
                    <DiagnosticParameterForm
                        key={parameterEditor.editor.revision}
                        entry={parameterEditor.editor.entry}
                        canRename={parameterEditor.canRename}
                        catalog={parameters}
                        pending={parameterEditor.pending}
                        onCancel={parameterEditor.close}
                        onSubmit={parameterEditor.submit}
                    />
                ) : draft && catalogId !== null ? (
                    <BearingCreation
                        key={[
                            draft.mode,
                            draft.targetId,
                            draft.fixedKind,
                            draft.prefill?.item.id,
                        ].join(':')}
                        mode={draft.mode}
                        catalogId={catalogId}
                        firms={tree.nodes}
                        items={tree.bearingItems}
                        initialFirmId={draft.initialFirmId}
                        initialTypeId={draft.initialTypeId}
                        fixedKind={draft.fixedKind}
                        firmToEdit={creation.firmToEdit}
                        example={draft.example}
                        prefill={draft.prefill}
                        onCancel={creation.close}
                        onSaved={creation.selectSaved}
                    />
                ) : creatingRepairWork && repairWorkRoot ? (
                    <section
                        aria-label="Создание записи справочника"
                        className="h-full min-h-0 p-4"
                    >
                        <RepairWorkForm
                            entry={{root: repairWorkRoot, works: tree.repairItems ?? []}}
                            onCancel={() => setCreatingRepairWork(false)}
                            onSaved={(item) => {
                                setCreatingRepairWork(false)
                                if (item.ciid)
                                    revealRepairWork(repairNodeId(item, tree.repairItems ?? []))
                            }}
                        />
                    </section>
                ) : (
                    <CatalogDetails
                        tab={tab}
                        selected={selected}
                        selectedId={selectedId}
                        hasExplicitSelection={hasExplicitSelection}
                        treeState={tree.state}
                        canEditCatalog={tree.canEditCatalog}
                        onRepairWorkSaved={(item) =>
                            revealRepairWork(repairNodeId(item, tree.repairItems ?? []))
                        }
                        nodes={tree.nodes}
                        bearingItems={tree.bearingItems}
                        bearingFirm={bearingFirm}
                        parameters={parameters}
                        canEditParameter={parameterEditor.canEdit}
                        onEditParameter={(item) => parameterEditor.open({mode: 'edit', item})}
                    />
                )}
            </ResizablePanel>
            {deleting && catalogId !== null && (
                <BearingDeleteDialog
                    node={deleting}
                    firmModelCount={firmModelCount(deleting.id)}
                    catalogId={catalogId}
                    onCancel={() => setDeleting(null)}
                    onDeleted={(id) => {
                        setDeleting(null)
                        if (selectedId === id || path.some((node) => node.id === id)) onSelect(null)
                    }}
                />
            )}
        </ResizablePanelGroup>
    )
}
