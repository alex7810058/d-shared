export type AcousticSource = 'archive' | 'savedMeasurements'

export type AcousticPeriod = {
    ts: string
    objectIdKnown: boolean
    objectId: string | null
} & (
    | {source: 'archive'; acsTypes?: number[]}
    | {source: 'savedMeasurements'; unitId: string; acsTypes: number[]}
)

export type AcousticAggregateContext = {
    status: 'resolved' | 'unresolved'
    uid: number | null
    unitId: string | null
    name: string | null
    placementId: number | null
    placementName: string | null
}

export type AcousticRecord = {
    source: AcousticSource
    aggregateContext?: AcousticAggregateContext
    recordKind: 'vector' | 'scalar'
    recordId: number
    pointNo: number
    sourcePointNo: number
    direction: number
    devType: number
    acsType: number
    acsMode: number
    units: number
    scale: number | null
    upperFreq: number
    lowHigh: number | null
    sourceComment: string
    value: number | null
    filterFreq?: number | null
    rotationFrequencyHz?: number | null
    legacyFilterFreqRaw?: number | null
    sampleCount?: number
    payloadSha256?: string
    sensorIndex?: number | null
    lowerSetpoint?: number | null
    upperSetpoint?: number | null
}

export type SpectraEntry = AcousticRecord & {
    key: string
    uid: number
    aggregateName: string
    period: AcousticPeriod
}
