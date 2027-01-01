import {useState, type Dispatch, type SetStateAction} from 'react'

import type {AcousticSource, SpectraFilters} from '@/features/measurement-selection'

type MeasurementPreferences = {
    preferredSource?: AcousticSource
    filtersBySource?: Partial<Record<AcousticSource, SpectraFilters>>
}

export type MeasurementPreferencesState = [
    MeasurementPreferences,
    Dispatch<SetStateAction<MeasurementPreferences>>,
]

const initialPreferences: MeasurementPreferences = {}

/** Сохраняет фильтры измерений каждого агрегата на время работы на «Главной». */
export function useMeasurementPreferences(aggregateKey: string): MeasurementPreferencesState {
    const [byAggregate, setByAggregate] = useState<Record<string, MeasurementPreferences>>({})
    return [
        byAggregate[aggregateKey] ?? initialPreferences,
        (action) =>
            setByAggregate((current) => {
                const previous = current[aggregateKey] ?? initialPreferences
                return {
                    ...current,
                    [aggregateKey]: typeof action === 'function' ? action(previous) : action,
                }
            }),
    ]
}
