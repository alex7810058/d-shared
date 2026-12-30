import type {ReactNode} from 'react'

import {useEquipmentTree} from '../hooks/useEquipmentTree'
import {useUnitTreeMove} from '../hooks/useUnitTreeMove'
import {EquipmentTreeContext, UnitTreeMoveContext} from '../model/context'

export function EquipmentTreeProvider({children}: {children: ReactNode}) {
    const tree = useEquipmentTree()
    const move = useUnitTreeMove()
    return (
        <EquipmentTreeContext.Provider value={tree}>
            <UnitTreeMoveContext.Provider value={move}>{children}</UnitTreeMoveContext.Provider>
        </EquipmentTreeContext.Provider>
    )
}
