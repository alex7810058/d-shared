import type {RouteReadHeaderDto} from '@/entities/route'
import type {RegisteredAnalyzer} from '@/features/active-analyzer'

import type {ReceptionPointDto, RouteBindingDto} from '../api/schemas'

export type SupportedFamily = 'STD500' | 'STD3300'
export type ImportSource = 'device' | 'files'
export type ImportMode = 'receive' | 'routes'
export type ReceptionState = 'idle' | 'loading' | 'empty' | 'error' | 'partial' | 'ready'

export type ImportRoute = Pick<RouteReadHeaderDto, 'id' | 'uid' | 'routeTypeId'> & {
    name: string
    functionCount: number
    deviceLabels?: string[]
}
export type ImportRouteType = {id: number; name: string}
export type RouteTaskRouteEntry = {
    uid: number
    measureRouteId: number
    kind?: 'route'
    unitName: string
    routeName: string
    routeTypeId?: number
    functionCount: number
    deviceLabels?: string[]
}
export type RouteTaskContourEntry = {
    kind: 'contour'
    uid: number
    unitName: string
    routeName: string
    functionCount: number
    mode: 31 | 32
    pointNo: number
    measureRouteId?: never
    routeTypeId?: never
    deviceLabels?: never
}
export type RouteTaskEntry = RouteTaskRouteEntry | RouteTaskContourEntry
export type RouteTaskForm = {name: string; entries: RouteTaskEntry[]}
export type RouteBinding = Pick<RouteBindingDto, 'uid' | 'deviceKey'> & {
    routeId: RouteBindingDto['measureRouteId']
}
export type ImportCapabilities = {acquisition: boolean; bindings: boolean}
export type AcquisitionTarget = {
    family: SupportedFamily
    deviceKey: string
    uid: number
    routeId: number
}
export type Std3300ReceptionTarget = Pick<AcquisitionTarget, 'uid' | 'routeId' | 'deviceKey'>
export type ReceptionPoint = Pick<ReceptionPointDto, 'routeItemId' | 'state'> & {
    number: ReceptionPointDto['sourcePointNumber']
}
export type ReceptionReport = {
    success: boolean
    noMeasuredData: boolean
    measuredPointCount: number | null
    blockReasons: string[]
    points: ReceptionPoint[]
}
export type Std3300ReceptionReport = ReceptionReport & {writePerformed: boolean}
export interface DataImportRepository {
    getDevices: () => Promise<RegisteredAnalyzer[]>
    getRoutes: (uid: number, targetDeviceTypeCode?: number) => Promise<ImportRoute[]>
    getRouteTypes: () => Promise<ImportRouteType[]>
    getCapabilities: (family: SupportedFamily) => Promise<ImportCapabilities>
    getBindings: (
        family: SupportedFamily,
        deviceKey: string,
        uid: number,
    ) => Promise<RouteBinding[]>
    acquire: (target: AcquisitionTarget) => Promise<ReceptionReport>
}
