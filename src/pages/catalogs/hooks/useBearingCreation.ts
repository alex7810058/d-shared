import {useIsMutating} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'

import type {CatalogItemBase} from '@/entities/catalog'
import type {BearingKind, BearingPrefillSource} from '@/features/bearing-editor'
import type {CatalogNode} from '@/features/catalog-tree'
import {queryKeys} from '@/shared/api'

import {catalogNodePath} from '../model/catalog-details'

export type BearingCreationMode = 'firm' | 'edit-firm' | 'bearing' | 'copy-bearing'

type BearingCreationDraft = {
    mode: BearingCreationMode
    targetId?: string
    initialFirmId?: number
    initialTypeId?: number
    example?: CatalogItemBase
    prefill?: BearingPrefillSource
    fixedKind?: BearingKind
}

/** Выбирает сохранённую запись, пока форма её черновика открыта. */
export function useBearingCreationSave(onSaved: (id: string) => void) {
    const saveHandler = useRef<typeof onSaved | null>(null)
    useLayoutEffect(() => {
        saveHandler.current = onSaved
        return () => {
            saveHandler.current = null
        }
    }, [onSaved])

    return (id: string) => saveHandler.current?.(id)
}

/** Открывает форму из текущего выбора или контекстного меню и выбирает сохранённую запись. */
export function useBearingCreation({
    nodes,
    nodeById,
    selected,
    kind,
    readBearingNodes,
    reveal,
    onSelectId,
}: {
    nodes: CatalogNode[]
    nodeById: ReadonlyMap<string, CatalogNode>
    selected: CatalogNode | undefined
    kind: BearingKind
    readBearingNodes: () => CatalogNode[]
    reveal: (id: string, nodes: CatalogNode[]) => void
    onSelectId: (id: string) => void
}) {
    const [draft, setDraft] = useState<BearingCreationDraft | null>(null)
    const [addMenuOpen, setAddMenuOpen] = useState(false)
    const renamingFirm = useIsMutating({mutationKey: queryKeys.catalogs.renameBearingFirm}) > 0

    function open(mode: BearingCreationMode, target = selected) {
        const targetPath = catalogNodePath(nodes, target?.id ?? null)
        const sourceFirm = catalogNodePath(nodes, selected?.id ?? null)[0]
        const prefill =
            mode === 'bearing' && selected?.kind === 'item' && selected.item && sourceFirm
                ? {item: selected.item, firmName: sourceFirm.name}
                : undefined
        setAddMenuOpen(false)
        setDraft({
            mode,
            targetId: target?.id,
            initialFirmId: targetPath[0]?.bearingCategoryId,
            initialTypeId: targetPath.findLast((node) => node.bearingTypeId !== undefined)
                ?.bearingTypeId,
            example: mode === 'copy-bearing' ? (target?.item ?? undefined) : undefined,
            prefill,
            fixedKind: mode === 'bearing' ? kind : undefined,
        })
    }

    function close() {
        setDraft(null)
    }

    function selectSaved(id: string) {
        if (!draft) return
        if (draft.mode !== 'edit-firm') reveal(id, readBearingNodes())
        close()
        onSelectId(id)
    }

    return {
        draft,
        firmToEdit: draft?.targetId ? nodeById.get(draft.targetId) : undefined,
        addMenuOpen,
        setAddMenuOpen,
        renamingFirm,
        addFirm: () => open('firm'),
        addBearing: (target?: CatalogNode) => open('bearing', target),
        editFirm: (target: CatalogNode) => open('edit-firm', target),
        copyBearing: (target: CatalogNode) => open('copy-bearing', target),
        close,
        selectSaved,
    }
}
