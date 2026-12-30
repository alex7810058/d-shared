import type {etalonApi} from '@/entities/etalon'
export type EquipmentStatus = 'emergency' | 'warning' | 'satisfactory' | 'unknown'
export type EquipmentTreeTab = 'aggregates' | 'standards'

export type EquipmentRecord = {
    id: string
    sourceId: string
    unitId?: string
    machineName?: string | null
    machineUnitId?: string | null
    /** Ревизия выбранного эталона R13, для рабочего агрегата отсутствует. */
    revision?: number
    name: string
    parentId: string | null
    order: number | null
    kind: 'placement' | 'unit'
    statusType?: EquipmentStatus
}
export type EquipmentNode = EquipmentRecord & {children: EquipmentNode[]}
export interface EquipmentRepository {
    getPlacements: () => Promise<EquipmentRecord[]>
    getUnits: () => Promise<EquipmentRecord[]>
}

export interface StandardsRepository {
    getRecords: () => Promise<StandardsData>
}
export type StandardsData = {
    reportOptions?: Awaited<ReturnType<typeof etalonApi.catalog>>['reportOptions']
    records: EquipmentRecord[]
    partial: boolean
}
