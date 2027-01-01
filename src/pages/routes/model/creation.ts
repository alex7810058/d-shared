import type {ConfigKind, MeasureRoute} from './types'

export const std3300RouteDeviceCode = 18

export const manualRouteDevices = {
    STD510: {label: 'СТД-510', code: 22},
    FALCON: {label: 'Falcon', code: 16},
} as const

export type ManualRouteFamily = keyof typeof manualRouteDevices

export const emptyRouteDevices = {
    STD500: {label: 'СТД-500', code: 21},
    ...manualRouteDevices,
} as const

export interface RouteModel {
    id: number
    name: string
    family: 'STD3300' | 'STD500' | ManualRouteFamily | null
}
export interface Std3300Creation {
    uid: number
    modelId: number
    routeTypeId: number
    name: string
    template: ConfigKind
    groups: {fulcrumNo: number; direction: string}[]
    config: {
        usedChannels: 1 | 2
        channelSensitivity1: number | null
        channelSensitivity2: number | null
    }
}
type EmptyRouteHeader = Pick<Std3300Creation, 'uid' | 'routeTypeId' | 'name'>

export type ManualRouteCreation = EmptyRouteHeader & {family: ManualRouteFamily}

export type EmptyRouteCreation =
    | ManualRouteCreation
    | (EmptyRouteHeader & {family: 'STD500'; modelId: number})

export interface CreationRepository {
    getModels(): Promise<RouteModel[]>
    getStd3300Capabilities(): Promise<boolean>
    create(input: Std3300Creation, isCurrentSession?: () => boolean): Promise<MeasureRoute>
    createManual(
        input: ManualRouteCreation,
        isCurrentSession?: () => boolean,
    ): Promise<MeasureRoute>
    createEmpty(input: EmptyRouteCreation, isCurrentSession?: () => boolean): Promise<MeasureRoute>
}
