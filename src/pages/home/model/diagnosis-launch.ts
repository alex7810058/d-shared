import type {ManualValue} from './diagnosis-manual-input'

export type DiagnosisLaunchRequest = {
    diagnosticRouteId: number
    date: string
    confirmedMissingProcessors?: string
    confirmedPreprocessing?: boolean
    manualSourceRunId?: number
    manualValues?: ManualValue[]
}
