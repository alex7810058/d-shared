import type {RegisteredAnalyzer} from '@/features/active-analyzer'

import type {ManualRouteFamily, RouteModel, manualRouteDevices} from './creation'
import type {ConfigKind, RouteOption} from './types'

export interface LegacyCreationAggregate {
    uid: number
    name: string
    fulcrumNumbers: number[]
}

interface CreationContext extends LegacyCreationAggregate {
    analyzerId: string
    routeTypeId: number
    template: ConfigKind
    groups: {fulcrumNo: number; direction: 'Horz' | 'Vert' | 'Axial'}[]
}

export type LegacyCreationDevice =
    | {family: 'STD500' | 'STD3300'; modelId: number; deviceTypeCode?: never}
    | {
          family: ManualRouteFamily
          deviceTypeCode: (typeof manualRouteDevices)[ManualRouteFamily]['code']
          modelId?: never
      }

export type LegacyCreationContext = CreationContext & LegacyCreationDevice

export interface LegacyCreationDecision {
    context: LegacyCreationContext | null
    reason: string
    code: string | null
}

export interface LegacyCreationInput {
    uid: number
    aggregate: LegacyCreationAggregate
    analyzer: RegisteredAnalyzer | null
    models: RouteModel[]
    types: RouteOption[]
    typeId?: number | null
}

export interface ManualCreationProtection {
    context: LegacyCreationContext
    current: () => boolean
    validate: () => Promise<void>
}
