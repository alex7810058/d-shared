import type {OperationsSeriesAxisUnit} from './acoustic-series'

/** Ось результата DSP (приходит с сервера без поля available). */
export type DspResultAxis = {
    origin: number
    step: number
    unit: string
    source?: string
}

export type DspSourceRecord = {
    source: string
    recordKind: string
    recordId: number
    ts: string
    objectIdKnown: boolean
    objectId: string | null
    payloadSha256: string
}

export type DspResultRecord = {
    resultIndex: number
    sourceIndex: number
    sourceRecord: DspSourceRecord
    pointNo: number
    direction: number
    acsType: number
    acsMode: number
    units: number
    scale: number
    devType: number
    upperFreq: number
    numAvg: number
    filterFreq: number
    comment: string
    sampleCount: number
    phaseCount: number
    payloadSha256: string
    phaseSha256: string
    axis: DspResultAxis
    completedSteps: unknown[]
    calculated: boolean
}

export type DspFailure = {
    sourceIndex: number
    stepIndex: number
    processorId: string
    reason: string
}

export type DspPreviewStatus = 'PREVIEW_READY' | 'PARTIAL' | 'BLOCKED'

export type DspResultSummary = {
    contractVersion: number
    status: DspPreviewStatus
    runId: string
    uid: number
    unitId: string
    assemblyId: number
    assemblyRevision: number
    assemblyTypeCode: number
    hubId: string
    processId: number
    expiresAt: string
    sourceCount: number
    sourceRecords: DspSourceRecord[]
    resultCount: number
    results: DspResultRecord[]
    failures: DspFailure[]
    apiReadCalls: number
    legacyNumericParityProven: boolean
    databaseWritePerformed: boolean
    saveSupported: boolean
}

/** Отсчёты результата DSP. Float64Array согласно контракту API. */
export type DspResultSeries = {
    axisUnit: OperationsSeriesAxisUnit
    origin: number
    step: number
    amplitudes: Float64Array
    totalSampleCount: number
    hasMore: boolean
}
