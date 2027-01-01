import type {Diagnosis} from '@/entities/diagnosis'

export type SavedFailureEstimate =
    | {status: 'absent' | 'unavailable' | 'alreadyFailed'}
    | {
          status: 'predicted'
          source: 'DS' | 'DP'
          name: string | null
          date: string | null
          threshold: number | null
      }

export type ArchivedDiagnosis = {
    blocks: Diagnosis['blocks']
    partial: boolean
    failureEstimate: SavedFailureEstimate
}
