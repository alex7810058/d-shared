import {createContext, type ReactNode} from 'react'

import type {EtalonSummary} from '@/entities/etalon'

import type {useEquipmentTree} from '../hooks/useEquipmentTree'
import type {useUnitTreeMove} from '../hooks/useUnitTreeMove'

export const UnitTreeMoveContext = createContext<ReturnType<typeof useUnitTreeMove> | null>(null)

export const EquipmentTreeContext = createContext<ReturnType<typeof useEquipmentTree> | null>(null)

export const StandardUpdateContext = createContext<
    | ((props: {
          etalon: Pick<EtalonSummary, 'etalonId' | 'revision' | 'name'>
          close: () => void
      }) => ReactNode)
    | null
>(null)
