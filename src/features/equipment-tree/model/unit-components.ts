import type {JsonObject, JsonValue} from './json'

export type UnitBlockPlacementDto = {
    cinematic?: string
    functional?: string
}

export type UnitBlockTypeDto = {
    label: string
    value: string
}

export type UnitBlockDto = {
    id: string
    name: string
    placement: UnitBlockPlacementDto
    lowerBound?: string | number
    upperBound?: string | number
    first_shaft: string | number
    maxVibration?: string
    first_fulcrum: string | number
    maintenancePeriod?: string
    image?: null
    number?: string | number
    blockNumber?: string | number
    btwRepair?: string | number | null
    foMin?: string | number | null
    foMax?: string | number | null
    type?: UnitBlockTypeDto | string | number
    leadingShaft?: string | number
    leadingFulcrum?: string | number
}

export type UnitShaftPlacementDto = {
    cinematic: string
    functional: string
}

export type UnitShaftDto = {
    id: string
    _fulcrum_placements?: JsonObject | JsonValue[]
    name?: string
    block?: string
    index?: string
    isNew?: boolean
    number?: string
    placement?: UnitShaftPlacementDto
    is_leading?: boolean
    calculationMode?: string
    drivingShaft?: string | null
    transmission?: string | null
    _texts?: JsonValue[]
}

export type UnitFulcrumShaftDto = {
    label: string
    value: string
}

export type UnitFulcrumPlacementDto = {
    functional: string
}

export type UnitFulcrumDto = {
    id: string
    name: string
    shaft: string | UnitFulcrumShaftDto
    axialSensitivity: string | number
    verticalSensitivity: string | number
    horizontalSensitivity: string | number
    block?: string
    isNew?: boolean
    number?: string | number
    placement?: UnitFulcrumPlacementDto
}

export type UnitBearingDto = {
    id: string
    cid?: string
    ciid?: string
    kind: string
    isNew?: boolean
    d_in_mm?: number
    fulcrum?: string | null
    fulcrumId?: string | null
    d_out_mm?: number
    d_roller_mm?: number
    rollers_cnt?: number
    catalogItemId?: number | string
    bearingSearchName?: string
    contact_angle_deg?: number | string
    d_shaft_mm?: number
    thrust_pad_cnt?: number
    journal_pad_cnt?: number
    axial_clearance_mm?: number
    radial_clearance_mm?: number
}

export type UnitTransmissionPlacementDto = {
    functional: string
}

export type UnitTransmissionDto = {
    id: string
    name: string
    type: string
    block?: string
    isNew: boolean
    ratio: string
    slave: string
    master: string
    number: number
    placement?: UnitTransmissionPlacementDto
    drivenElement: string | number
    drivingElement: string | number
    transmissionRatio: string
}

export type UnitSupplementDto = {
    id: string
    kind: string
    type: string
    count: string
    isNew: boolean
    shaft: string
    npoles: string | number
    nblades: string | number
    nlamels: string
    nsticks: string | number
}

export type UnitPossibleDefectDto = {
    id?: string
    name?: string
    number?: string | number
    fulcrums?: string[]
    fulcrumIds?: string[]
    is_active?: boolean
    isSelected?: boolean
    fulcrum_ids?: string[]
    diag_state_id?: number | string
    nativeWorkingDsId?: string
    processorSourceId?: number | string
    processorSourceSha256?: string
    nativeAssignmentRemoved?: boolean
    isNew?: boolean
    block?: string
}
