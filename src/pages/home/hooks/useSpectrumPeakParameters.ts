import {useState} from 'react'

import type {SpectraEntry} from '@/features/measurement-selection'

/** Хранит ручную частоту по записи и опоре, а порог — для текущего набора спектров. */
export function useSpectrumPeakParameters(entry: SpectraEntry | undefined) {
    const [manualFrequencies, setManualFrequencies] = useState(new Map<string, number>())
    const [threshold, setThreshold] = useState(2)
    const key = entry && JSON.stringify([entry.key, entry.pointNo])

    return {
        key,
        threshold,
        manualFrequency: key ? manualFrequencies.get(key) : undefined,
        change(frequency: number | undefined, nextThreshold: number) {
            setThreshold(nextThreshold)
            if (key && frequency !== undefined)
                setManualFrequencies((previous) => new Map(previous).set(key, frequency))
        },
        restore() {
            if (!key || !manualFrequencies.has(key)) return
            setManualFrequencies((previous) => {
                const next = new Map(previous)
                next.delete(key)
                return next
            })
        },
    }
}

export type SpectrumPeakParameters = ReturnType<typeof useSpectrumPeakParameters>
