import type {JsonObject, MeasureRoute} from './types'

export type Std500Direction = 'Vert' | 'Horz' | 'Axial'
export const calculationRouteDirections = [
    'Vert',
    'Horz',
    'Axial',
    'Bend',
    'Tacho',
    'Value',
] as const
export type CalculationRouteDirection = (typeof calculationRouteDirections)[number]
export type Std500Mode = 'Ordinary' | 'Rounded'
export type Std500RouteKind = 'MAIN' | 'SPECIAL' | 'RMS'
export interface EditorMutation {
    action:
        | 'add-fulcrum-standard'
        | 'add-direction-standard'
        | 'add-function'
        | 'delete-item'
        | 'delete-direction'
        | 'delete-fulcrum'
        | 'clear'
        | 'correct-device-type'
        | 'clean-by-freq'
        | 'working-base-replace'
        | 'paste-fulcrum'
        | 'paste-direction'
    targetFulcrumNo?: number
    targetDirection?: Std500Direction
    clipboardItems?: JsonObject[]
    collisionAction?: 'replace' | 'allow-duplicate'
    targetItemId?: number
    mode?: Std500Mode
    displayName?: string
    sourceUid?: number
    sourceMeasureRouteId?: number
    fulcrumNumbers?: number[]
    outOfRangeConfirmed?: boolean
}
export type DraftMutation =
    | EditorMutation
    | {action: 'replace-fulcrum-standard'; targetFulcrumNo: number}
    | {
          action: 'replace-direction-standard'
          targetFulcrumNo: number
          targetDirection: Std500Direction
      }
    | {
          action: 'replace-function'
          targetFulcrumNo: number
          targetDirection: Std500Direction
          mode: Std500Mode
          displayName?: string
      }

export type Std500Replacement = Extract<DraftMutation, {action: `replace-${string}`}>

export interface PasteSummary {
    scope: 'fulcrum' | 'direction'
    collisionAction: 'append' | 'replace' | 'allow-duplicate'
    targetExistingItemCount: number
    removedItemCount: number
    appendedItemCount: number
    duplicateSlotCount: number
    saveBlockedByDuplicates: boolean
}
export interface EditorMutationResult {
    route: MeasureRoute
    pasteSummary?: PasteSummary
    warnings: string[]
    cleared: boolean
    sha: string
}
export type EditorTarget<Direction extends CalculationRouteDirection = Std500Direction> =
    | {kind: 'route'}
    | {kind: 'fulcrum'; fulcrumNo: number}
    | {kind: 'direction'; fulcrumNo: number; direction: Direction}
    | {kind: 'item'; itemId: number}
export type CalculationRouteTarget = EditorTarget<CalculationRouteDirection>

export interface EditorForm {
    action: 'add-fulcrum-standard' | 'add-direction-standard' | 'add-function' | 'edit-function'
    itemId?: number
    fulcrumNo: number
    direction: Std500Direction
    mode: Std500Mode
    displayName?: string | null
}
