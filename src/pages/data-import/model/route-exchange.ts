import type {z} from 'zod'

import type {jsonObjectSchema} from '@/shared/lib/validation'

export type ExchangeTarget = {family: 'STD500' | 'STD3300'; deviceKey: string}
export type RouteTaskInput = {
    routeName: string
    selections: {uid: number; measureRouteId: number}[]
}
type Std500RouteUploadInput = ExchangeTarget & {family: 'STD500'} & RouteTaskInput
export type Std3300RouteUploadInput = ExchangeTarget & {family: 'STD3300'} & (
        | (RouteTaskInput & {usedChannels?: 1 | 2})
        | {uid: number; measureRouteId: number; savedRouteName: string}
    )
export type RouteUploadInput = Std500RouteUploadInput | Std3300RouteUploadInput
export type PreparedRouteUpload =
    | (Std3300RouteUploadInput & {arm: z.infer<typeof jsonObjectSchema>; semanticSha256: string})
    | (Std500RouteUploadInput & {armToken: string; semanticSha256: string})
export type RouteTaskPreview = {selectedRouteCount: number; physicalPointCount: number}
export type ExchangeState = 'ready' | 'partial' | 'error' | 'uncertain'
export type RouteUploadResult = {
    state: ExchangeState
    message: string
    reasons: string[]
    writeLocked: boolean
}
export type DeviceInventoryRoute = {
    number: number
    name: string
    kind: string
    pointCount: number
    measuredPointCount: number | null
    routeInfoSemanticSha256?: string
}
export type RouteInventoryResult = {
    state: 'ready' | 'empty' | 'partial' | 'error'
    routes: DeviceInventoryRoute[] | null
    device?: {model?: string; number?: number; programVersion?: string}
    reasons: string[]
}
