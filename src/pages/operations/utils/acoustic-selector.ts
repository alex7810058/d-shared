import type {SpectraEntry} from '@/features/measurement-selection'

export interface AcousticSelector {
    uid?: number
    unitId?: string
}

/**
 * Возвращает селектор для запроса ряда: для сохранённых измерений — unitId,
 * для архивных — uid. Не бросает исключение при отсутствии unitId —
 * валидация выполняется через {@link requireAcousticSelector}.
 */
export function deriveAcousticSelector(entry: SpectraEntry): AcousticSelector {
    if (entry.source === 'savedMeasurements') {
        const unitId =
            entry.period.source === 'savedMeasurements' ? entry.period.unitId : undefined
        return {unitId}
    }
    return {uid: entry.uid}
}

/**
 * Проверяет, что селектор достаточен для запроса. Бросает, если данных не хватает.
 */
export function requireAcousticSelector(entry: SpectraEntry): AcousticSelector {
    const selector = deriveAcousticSelector(entry)
    if (entry.source === 'savedMeasurements' && !selector.unitId) {
        throw new Error('Отсутствует исходный идентификатор агрегата')
    }
    return selector
}
