import type {RouteReadHeaderDto} from '@/entities/route'

import type {EditorConfig} from './editor-config'
import type {Std500RouteKind} from './editor-mutation'

export type Json = null | boolean | number | string | Json[] | {[key: string]: Json}
export type JsonObject = {[key: string]: Json}
export type ConfigKind = 'standard' | 'special' | 'rms'

export interface RouteItem {
    id: number
    /** Исходная функция для проверки длинного исторического имени при сохранении копии. */
    std500CopiedDisplayNameSourceId?: number
    tagAddr: string | null
    enabled: boolean
    sortOrder: number
    measurementConfig: EditorConfig
    raw: JsonObject
}

export interface MeasureRoute extends Pick<RouteReadHeaderDto, 'id' | 'uid'> {
    /** Обозначение пустого черновика после удаления всех функций; в DTO не отправляется. */
    editorAggregateIdentity?: string
    name: string
    routeTypeId: number
    items: RouteItem[]
    raw: RouteReadHeaderDto
}

export interface RouteOption {
    id: number
    name: string
}
export interface SavedMeasureRoute extends MeasureRoute {
    savedItemIds: Record<number, number>
}
export interface UnitChannel {
    no: number
    name: string
}
export interface EditorCapabilities {
    std500: boolean
    mutationSupported?: boolean
    workingBaseExactCopySupported?: boolean
    mainRouteTypeId?: number
    routeKinds?: Array<{kind: Std500RouteKind; routeTypeId: number; roundedDirections: string[]}>
    directions: string[]
    modes: string[]
}
export interface RoutesRepository {
    getRoutes(uid: number, isCurrent?: () => boolean): Promise<MeasureRoute[]>
    getDiagnostics(uid: number): Promise<MeasureRoute[]>
    getTypes(): Promise<RouteOption[]>
    getChannels(uid: number): Promise<UnitChannel[]>
    getCapabilities(): Promise<EditorCapabilities>
    save(
        base: MeasureRoute,
        draft: MeasureRoute,
        capabilities?: EditorCapabilities,
        isCurrentSession?: () => boolean,
    ): Promise<SavedMeasureRoute>
}

export interface FunctionFields {
    fulcrumNo: number
    direction: string
    mode: string
    upperFreq: number | ''
    size: number | ''
    avgCount: number | ''
    filterFreq: number | ''
    warnLimit: number | null
    alarmLimit: number | null
    comment: string
}
