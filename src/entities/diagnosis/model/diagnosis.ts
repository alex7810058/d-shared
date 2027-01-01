export type TemporaryHighLimit = {
    fulcrumId: string
    referenceParameterId: number
    targetNo: number
    highLimit: number
}

export type DiagnosisParameter = {
    source?: {
        processorName: string
        pointNo: number
        targetNo: number
        referenceParameterId?: number
        fulcrumId?: string
    }
    locatorConfiguredEnabled?: boolean
    schemeTarget?: SchemeTarget
    /** Цель не удалось сопоставить; false также допускает известную цель без собственной области (подшипник). */
    targetUnresolved?: boolean
    name: string
    fulcrumNumber?: number | null
    info?: string | null
    value: number | null
    low: number | null
    high: number | null
    enabled?: boolean | null
    state?: 'normal' | 'warning' | 'critical' | 'unknown'
}
export type DefectStatus = 'emergency' | 'warning' | 'satisfactory' | 'no-data'
export type SchemeTarget = {kind: 'fulcrum' | 'shaft' | 'transmission' | 'supplement'; id: string}

export type SchemeObject = SchemeTarget | {kind: 'block'; id: string}

export type SchemeDiagnosis = {
    diagnosisKey?: string
    spinFrequencies?: Record<number, number>
    showFulcrumParameters: (id: string) => void
}
export type DiagnosisDefect = {
    id?: string
    order?: number
    fulcrumIds?: string[]
    targetNumber?: number
    repairRecommendations?: {code: string; name: string}[]
    disabled?: boolean
    source?: {offset: number; stateName: string; processorName: string; referenceStateId: number}
    name: string
    /** Достаточность по И/ИЛИ legacy; null — в сохранённом ответе недостаточно признаков. */
    hasEnoughData?: boolean | null
    missingData?: string[]
    /** Цель, сопоставленная адаптером с текущей конфигурацией; не исторический снимок. */
    schemeTarget?: SchemeTarget
    status?: DefectStatus
    strengthLevel?: 0 | 1 | 2 | 3 | null
    probabilityLevel?: 0 | 1 | 2 | 3 | null
    probability: number | null
    strength: number | null
    parameters: DiagnosisParameter[]
}
export type Diagnosis = {
    objectId?: string
    /** Частота вращения в Гц по номеру опоры в архиве. */
    spinFrequencies?: Record<number, number>
    vibrations?: {fulcrumNumber: number; direction: 'В' | 'Г' | 'О'; value: number | null}[]
    parameters?: DiagnosisParameter[]
    parameterCoverage?: 'all' | 'linked-only'
    runId?: number
    comment?: string
    date: string
    blocks: {id?: string; order?: number; name: string; defects: DiagnosisDefect[]}[]
    fulcrums?: {id: string; blockId: string; pointNo: number; order: number}[]
    partial: boolean
    schemeReadingsUnavailable?: boolean
    information?: {title: string; params: string[]; comment: string | null}[] | null
}

export type DiagnosisRun = {
    id: number
    date: string
    comment?: string
    diagnosticRouteId?: number
    active?: boolean
    isForecast?: boolean
}

/** Запись получена, но в ней нет сохранённых данных для показа диагноза. */
export class DiagnosisResultUnavailableError extends Error {
    constructor() {
        super('Сохранённый результат диагноза недоступен')
    }
}
