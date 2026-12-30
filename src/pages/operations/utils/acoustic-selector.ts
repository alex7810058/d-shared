import type {OperationsSpectraEntry} from '../model/canonical-acoustics'

export interface AcousticSelector {
    uid?: number
    unitId?: string
}

/** Canonical selector для DSP и графиков: всегда используется uid выбранного агрегата. */
export function deriveAcousticSelector(entry: OperationsSpectraEntry): AcousticSelector {
    return {uid: entry.uid}
}

/** Проверяет, что канонический selector достаточен для запроса. */
export function requireAcousticSelector(entry: OperationsSpectraEntry): AcousticSelector {
    const selector = deriveAcousticSelector(entry)
    if (!Number.isSafeInteger(selector.uid) || (selector.uid ?? 0) <= 0) {
        throw new Error('Отсутствует uid агрегата')
    }
    return selector
}

/** Отдельный selector для аналитического/аудитного чтения по unitId. */
export function deriveUnitAnalyticsSelector(entry: OperationsSpectraEntry): AcousticSelector {
    if (entry.source === 'savedMeasurements') {
        const unitId = entry.period.source === 'savedMeasurements' ? entry.period.unitId : undefined
        if (!unitId) throw new Error('Отсутствует unitId агрегата')
        return {unitId}
    }
    return {uid: entry.uid}
}
