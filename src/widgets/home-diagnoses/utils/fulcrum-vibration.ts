import {parseAggregateConfiguration, schemeElements} from '@/entities/aggregate'

import type {Diagnosis, DiagnosisRun} from '../model/diagnosis'

type VibrationRun = Pick<Diagnosis, 'date' | 'vibrations' | 'fulcrums' | 'runId'>
export type VibrationMeasurement = {date: string; runId: number | null}

/** Выбирает только запуски, для которых нужно загрузить результат. */
export function vibrationRequests(measurements: VibrationMeasurement[]): DiagnosisRun[] {
    return measurements.flatMap(({date, runId}) => (runId === null ? [] : [{date, id: runId}]))
}

/** Возвращает прочерки на исходные даты, в том числе при ошибке повторного чтения. */
export function vibrationRows(
    measurements: VibrationMeasurement[],
    requests: DiagnosisRun[],
    results: {isSuccess: boolean; data: Diagnosis | undefined}[],
): VibrationRun[] {
    const byId = new Map(
        requests.map(({id}, i) => {
            const result = results[i]
            return [id, result?.isSuccess ? result.data : undefined]
        }),
    )
    return measurements.map(({date, runId}) => {
        if (runId === null) return {date, vibrations: []}
        const result = byId.get(runId)
        if (!result) return {date, vibrations: []}
        return {date, runId, fulcrums: result.fulcrums, vibrations: result.vibrations}
    })
}

/** Выбирает общий снимок для шкалы и нумерации, а для старого архива — первый доступный результат. */
export function vibrationReference(runs: VibrationRun[]) {
    return runs.find((run) => run.fulcrums) ?? runs.find((run) => run.runId !== undefined)
}

/** Сопоставляет значения разных дат по ID опоры. В старом архиве доступен только номер. */
export function alignVibrationRuns(runs: VibrationRun[]) {
    const numbers = new Map<string, number | null>()
    const occupied = new Set<number>()
    return runs.map((run) => {
        if (!run.fulcrums) return run
        const ids = new Map<number, string>()
        // Неоднозначные номера и ID нельзя переносить ни внутри снимка, ни между датами.
        const points = run.fulcrums
        for (const {id, pointNo} of points) {
            const conflict = points.some(
                (p) =>
                    (p.id === id && p.pointNo !== pointNo) ||
                    (p.id !== id && p.pointNo === pointNo),
            )
            if (conflict) {
                if (!numbers.has(id)) numbers.set(id, null)
                occupied.add(pointNo)
                continue
            }
            ids.set(pointNo, id)
            // Перенумерованная опора занимает только свой последний номер.
            if (numbers.has(id) || occupied.has(pointNo)) continue
            numbers.set(id, pointNo)
            occupied.add(pointNo)
        }
        const vibrations = run.vibrations?.flatMap((value) => {
            const id = ids.get(value.fulcrumNumber)
            const number = id && numbers.get(id)
            return number ? [{...value, fulcrumNumber: number}] : []
        })
        return {...run, vibrations}
    })
}

/** Сначала показывает опоры в порядке последнего диагноза, затем остальные по номеру. */
export function vibrationFulcrumNumbers(runs: VibrationRun[], fulcrums: number[]) {
    const ordered = new Set(vibrationReference(runs)?.fulcrums?.map((f) => f.pointNo))
    const rest = new Set([
        ...fulcrums,
        ...runs.flatMap((run) => run.vibrations?.map((v) => v.fulcrumNumber) ?? []),
    ])
    for (const point of ordered) rest.delete(point)
    return [...ordered, ...[...rest].sort((a, b) => a - b)]
}

/** Находит текущий предел блока по устойчивому ID опоры и привязывает его к номеру из снимка. */
export function blockSpeedScale(
    rows: unknown[] | undefined,
    uid: number,
    snapshot: Diagnosis['fulcrums'],
) {
    const result: Record<number, number> = {}
    if (!rows || !snapshot?.length) return result
    let unit
    try {
        unit = parseAggregateConfiguration(rows, uid)
    } catch {
        return result
    }
    const points = schemeElements(unit, 'fulcrum')
    for (const {id, pointNo} of snapshot) {
        if (snapshot.filter((p) => p.id === id || p.pointNo === pointNo).length !== 1) continue
        const matches = points.filter((p) => p.id === id)
        if (matches.length !== 1) continue
        const blocks = unit.blocks.filter((b) => b.id === matches[0]!.block)
        if (blocks.length !== 1) continue
        const speed = blocks[0]!.maxSpeed
        const value =
            typeof speed === 'string' && /^\d+(?:[.,]\d+)?$/.test(speed.trim())
                ? Number(speed.replace(',', '.'))
                : speed
        if (typeof value === 'number' && Number.isFinite(value) && value > 0)
            result[pointNo] = value
    }
    return result
}

/** Определяет высоту столбика. */
export function vibrationBarHeight(value: number | null, maximum: number | null): number | null {
    if (
        value === null ||
        maximum === null ||
        !Number.isFinite(value) ||
        !Number.isFinite(maximum) ||
        value < 0 ||
        maximum <= 0
    )
        return null
    return Math.min(value / maximum, 1) * 100
}
