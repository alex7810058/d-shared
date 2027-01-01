import type {Diagnosis} from '../model/diagnosis'

type Readings = Pick<Diagnosis, 'vibrations' | 'spinFrequencies'>

/** После перенумерации связывает сохранённые частоты и виброскорости с текущими опорами по ID. */
export function schemeReadings(
    current: {id: string; number: number}[],
    archived: Diagnosis['fulcrums'],
    values: Readings,
): Readings {
    if (!archived) return values
    const numbers = new Map<number, number>()
    for (const {id, pointNo} of archived) {
        if (archived.some((p) => (p.id === id) !== (p.pointNo === pointNo))) continue
        const destination = current.find((p) => p.id === id)?.number
        if (!destination || !Number.isSafeInteger(destination) || destination < 1) continue
        if (current.some((p) => (p.id === id) !== (p.number === destination))) continue
        numbers.set(pointNo, destination)
    }
    const spinFrequencies: Record<number, number> = {}
    for (const [from, to] of numbers) {
        const frequency = values.spinFrequencies?.[from]
        if (frequency !== undefined) spinFrequencies[to] = frequency
    }
    return {
        spinFrequencies,
        vibrations: values.vibrations?.flatMap((reading) => {
            const fulcrumNumber = numbers.get(reading.fulcrumNumber)
            return fulcrumNumber ? [{...reading, fulcrumNumber}] : []
        }),
    }
}
