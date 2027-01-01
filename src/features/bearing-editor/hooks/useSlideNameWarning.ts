import {useEffect} from 'react'
import {toast} from 'sonner'

import type {CatalogItemBase} from '@/entities/catalog'
import type {CatalogNode} from '@/features/catalog-tree'

import {bearingKindFromDetails} from '../model/mappers'

function hasDuplicate(firm: CatalogNode, name: string, selectedId?: number) {
    const key = name.trim().toLocaleLowerCase('ru')
    function matches(node: CatalogNode): boolean {
        if (node.kind === 'folder') return node.children.some(matches)
        const item = node.item
        return (
            !!item &&
            !item.deleted_at &&
            item.id !== selectedId &&
            bearingKindFromDetails(item.details) === 'slide' &&
            item.name.trim().toLocaleLowerCase('ru') === key
        )
    }
    return !!key && firm.children.some(matches)
}

function warn(firm: string, name: string) {
    toast.warning(
        `У фирмы «${firm}» уже есть подшипник скольжения «${name.trim()}». Проверьте название и параметры.`,
        {id: 'bearing-duplicate-name'},
    )
}

/** Повторяющиеся имена допустимы в старых справочниках. Проверяем всю фирму, включая вложенные виды. */
export function useSlideNameWarning(
    selected: CatalogItemBase | null,
    originalFirm: CatalogNode | undefined,
) {
    const id = selected?.id
    const name = selected?.name
    const firmName = originalFirm?.name
    const duplicate =
        !!selected &&
        !!originalFirm &&
        bearingKindFromDetails(selected.details) === 'slide' &&
        hasDuplicate(originalFirm, selected.name, selected.id)
    useEffect(() => {
        if (duplicate && name && firmName) warn(firmName, name)
    }, [duplicate, name, firmName, id])

    return (firm: CatalogNode, nextName: string) => {
        if (hasDuplicate(firm, nextName, id)) warn(firm.name, nextName)
    }
}
