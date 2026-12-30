import {createContext} from 'react'

export type TreeDestination =
    | {kind: 'unit'; placementId: number; afterUnitId: number | null}
    | {kind: 'standard'; parentCategoryId: number | null; afterEtalonId: number | null}

export type TreeClipboard = {
    busy: boolean
    hasSource: boolean
    hasBlock?: boolean
    copyBlock?: (unitId: number, blockId: string) => void
    copy: (id: number, revision?: number) => Promise<void>
    paste: (target: TreeDestination) => Promise<void>
}
export const TreeClipboardContext = createContext<TreeClipboard | null>(null)
