import type {JsonObject} from './json'
import type {
    UnitBlockDto,
    UnitShaftDto,
    UnitFulcrumDto,
    UnitBearingDto,
    UnitTransmissionDto,
    UnitSupplementDto,
    UnitPossibleDefectDto,
} from './unit-components'

/** Формат записей по предоставленным ответам API; это наблюдаемый срез, а не серверная схема. */
export type UnitDto = {
    id: number
    placement_id: number | null
    created_at: string
    last_updated_at: string
    deleted_at: null | string
    total_op_time: JsonObject
    unitid: string
    name: string
    description: null | string
    template: null | string
    tcatalog: null | string
    allow_multiple_input_shafts: boolean
    blocks: UnitBlockDto[]
    shafts: UnitShaftDto[]
    fulcrums: UnitFulcrumDto[]
    bearings: UnitBearingDto[]
    transmissions: UnitTransmissionDto[]
    supplements: UnitSupplementDto[]
    possible_defects: UnitPossibleDefectDto[]
    order_index: number | null
    statusType?: string
}

export type UnitPlacementDto = {
    id: number
    parent_id: number | null
    level: number
    created_at: string
    last_updated_at: string
    deleted_at: null | string
    name: string
    description: null | string
    order_index: number | null
}
