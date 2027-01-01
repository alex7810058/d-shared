import {skipToken, useQuery} from '@tanstack/react-query'
import {useMemo} from 'react'

import {useSessionStore} from '@/entities/session'
import type {SpectraEntry} from '@/features/measurement-selection'
import {queryKeys} from '@/shared/api'

import {getLegacySpectrumPeakEquipment} from '../api/spectrum-peak-legacy-equipment-repository'
import type {SpectrumCharacteristicFrequency} from '../utils/spectrum-peak-analysis'
import {
    getSpectrumPeakEquipment,
    getSpectrumPeakMechanicalFrequencies,
} from '../utils/spectrum-peak-equipment'
import {useBearingHarmonicsConfiguration} from './useBearingHarmonicsConfiguration'

type Configuration = {
    uid: number
    source: 'legacy-concrete' | 'modern-native'
    semanticSha256: string
}

const emptyFrequencies: readonly SpectrumCharacteristicFrequency[] = []

/** Загружает параметры оборудования для анализа пиков обычного спектра. */
export function useSpectrumPeakEquipment(
    entry: SpectraEntry,
    frequency: number | undefined,
    configuration?: Configuration,
) {
    const {pointNo, sourcePointNo, source, acsMode, acsType, recordKind, direction} = entry
    const uid = configuration?.uid ?? entry.uid
    const canRead =
        configuration !== undefined &&
        acsMode === 1 &&
        acsType === 1 &&
        recordKind === 'vector' &&
        pointNo > 0 &&
        frequency !== undefined &&
        Number.isFinite(frequency) &&
        frequency > 0
    const legacy = configuration?.source === 'legacy-concrete'
    const legacySha = legacy ? configuration.semanticSha256 : undefined
    const canReadLegacy =
        canRead && source === 'archive' && pointNo === sourcePointNo && legacySha !== undefined
    const canReadModern = canRead && !legacy
    const modernQuery = useBearingHarmonicsConfiguration(uid, canReadModern)
    const legacyQuery = useQuery({
        queryKey: queryKeys.home.spectrumPeakLegacyEquipment(uid, pointNo, legacySha),
        queryFn: canReadLegacy
            ? ({signal}) => {
                  const session = useSessionStore.getState().sessionId
                  return getLegacySpectrumPeakEquipment(
                      uid,
                      pointNo,
                      legacySha,
                      () => !signal.aborted && useSessionStore.getState().sessionId === session,
                  )
              }
            : skipToken,
        staleTime: Infinity,
        retry: false,
    })
    const modernConfiguration = canReadModern && !modernQuery.isError ? modernQuery.data : undefined
    const legacyEquipment = canReadLegacy && !legacyQuery.isError ? legacyQuery.data : undefined

    return useMemo(() => {
        if (frequency === undefined) return emptyFrequencies
        if (legacyEquipment) return getSpectrumPeakMechanicalFrequencies(legacyEquipment, frequency)
        if (!modernConfiguration) return emptyFrequencies
        return getSpectrumPeakEquipment(
            modernConfiguration,
            {pointNo, acsMode, acsType, recordKind, direction},
            frequency,
        )
    }, [
        acsMode,
        acsType,
        direction,
        frequency,
        legacyEquipment,
        modernConfiguration,
        pointNo,
        recordKind,
    ])
}
