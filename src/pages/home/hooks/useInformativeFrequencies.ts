import {useState} from 'react'

import {type SpectraEntry, getSpectrumRotationFrequencyHz} from '@/features/measurement-selection'

import {bearingHarmonics, getSpectrumPointBearings} from '../utils/bearing-harmonics'
import {getInformativeMechanics} from '../utils/informative-mechanics'
import {useBearingHarmonicsConfiguration} from './useBearingHarmonicsConfiguration'

function bearingName(value: unknown) {
    return typeof value === 'string' ? value.trim() : ''
}

/** Подготавливает параметры опоры и частоты выбранного в окне подшипника. */
export function useInformativeFrequencies(entry: SpectraEntry) {
    const [selectedBearingId, selectBearing] = useState<string>()
    const f0 = getSpectrumRotationFrequencyHz(entry)
    const point = entry.sourcePointNo
    const configQuery = useBearingHarmonicsConfiguration(entry.uid, point > 0)
    const config = configQuery.isError ? undefined : configQuery.data
    const bearings = config
        ? getSpectrumPointBearings(config, point).map((bearing) => ({
              id: bearing.id,
              name:
                  bearingName(bearing.name) ||
                  bearingName(
                      config.catalog.find((item) => item.id === bearing.catalogItemId)?.name,
                  ),
          }))
        : []
    const selectedBearing = bearings.find(({id}) => id === selectedBearingId) ?? bearings[0]
    const bearingFrequencies = new Map(
        config && f0 !== undefined
            ? bearingHarmonics(config, point, f0)
                  .filter(({bearingId}) => bearingId === selectedBearing?.id)
                  .map(({kind, frequencyHz}) => [kind, frequencyHz])
            : [],
    )
    return {
        f0,
        point,
        mechanics: config ? getInformativeMechanics(config, point, f0) : undefined,
        mechanicsUnavailable: configQuery.isError || config?.topologyUnavailable === true,
        bearings,
        bearingFrequencies,
        selectedBearing,
        selectBearing,
        loadingBearings: configQuery.isLoading,
        failedBearings: configQuery.isError,
        failedCatalog: config?.catalogUnavailable,
    }
}
