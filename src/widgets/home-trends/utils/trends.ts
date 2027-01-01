import {z} from 'zod'

import {timeDelta, trendTime, type TrendTime} from './trend-time'

const parameter = z.object({
    rowKind: z.literal('Physical'),
    name: z.string().min(1),
    pointNo: z.number().int().positive(),
    targetNo: z.number().int().nonnegative(),
    blockName: z.string().nullable(),
    procScheme: z.number().nullable(),
    isVibration: z.boolean().nullish(),
    originalName: z.string().optional(),
    unit: z.string().nullish(),
    value: z.number().nullish().catch(null),
    failTimeOleDate: z.number().nullish().catch(null),
})
const schemes: Record<string, number> = {
    'Параметры U': 1,
    СКЗ: 2,
    'Параметры R': 5,
    Эксцесс: 8,
    Скаляры: 11,
    'СКЗ сигнала': 12,
    'Пик сигнала': 13,
}

// Фильтр Winads/ChooseHistoryDlg.cpp использует восемь имён из CRDiagParam.
const vibrationUnits = new Map([
    ['В.Виброскорость', 'мм/с'],
    ['Г.Виброскорость', 'мм/с'],
    ['О.Виброскорость', 'мм/с'],
    ['R1.Виброскорость', 'мм/с'],
    ['R2.Виброскорость', 'мм/с'],
    ['В.Виброперемещение', 'мкм'],
    ['Г.Виброперемещение', 'мкм'],
    ['О.Виброперемещение', 'мкм'],
])

// В архиве CADiagParam также известна единица перемещения R1 и R2.
const archiveUnits = new Map([
    ...vibrationUnits,
    ['R1.Виброперемещение', 'мкм'],
    ['R2.Виброперемещение', 'мкм'],
])

export type TrendPoint = TrendTime & {
    runId: number | null
    index: number
    value: number
}

export type TrendSeries = {
    key: string
    label: string
    unit?: string
    points: TrendPoint[]
    colorKey?: string
    upperLimit?: number
    failureDate?: string
    smoothed?: boolean
    forecast?: boolean
}

export type TrendForecasts = Map<
    string,
    {model?: string; points: Array<TrendTime & {value: number}>}
>

/** Переводит границы местных суток в UTC с учётом микросекунд в архиве. */
export function trendPeriod(start: Date | null, end: Date | null) {
    const from = start
        ? new Date(start.getFullYear(), start.getMonth(), start.getDate()).toISOString()
        : ''
    const till = end
        ? new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999)
              .toISOString()
              .replace(/Z$/, '999Z')
        : ''
    return {from, till, valid: Boolean(from && till && from <= till)}
}

function chronological<T extends {id: number}>(runs: T[], date: (run: T) => string) {
    return runs
        .map((run) => ({run, ...trendTime(date(run))}))
        .sort((a, b) => timeDelta(a, b) || a.run.id - b.run.id)
}

// FDate — местное календарное время OLE, последняя запись определяет горизонт ряда.
function failureDate(days: number | null | undefined) {
    if (!days || days < 1 || days >= 2958466) return undefined
    const time = new Date(
        1899,
        11,
        30 + Math.trunc(days),
        0,
        0,
        0,
        Math.round((days % 1) * 86400000),
    )
    return time.toISOString()
}

function appendPoint(series: TrendSeries, point: TrendPoint) {
    for (let i = series.points.length - 1; i >= 0; i--) {
        const previous = series.points[i]
        if (previous?.index !== point.index) break
        if (previous.value === point.value) return
    }
    series.points.push(point)
}

/** Собирает параметры группы и их рассчитанные значения из архива. */
export function trendParameterOptions(
    runs: Array<{
        id: number
        date: string
        legacyDParams: unknown[] | null
        trendParameters?: unknown[]
    }>,
    group: string,
) {
    type ParameterSeries = TrendSeries & {pointNo: number; targetNo: number; name: string}
    const result = new Map<string, Map<string | undefined, ParameterSeries>>()
    for (const [index, {run, time, micros}] of chronological(runs, (row) => row.date).entries()) {
        for (const raw of run.legacyDParams ?? run.trendParameters ?? []) {
            const parsed = parameter.safeParse(raw)
            if (!parsed.success) continue
            const row = parsed.data
            const matches =
                group === 'Вибрация'
                    ? (row.isVibration ?? vibrationUnits.has(row.originalName ?? row.name))
                    : group === 'Параметры A'
                      ? /^a/i.test(row.name)
                      : group === 'Параметры D'
                        ? /^d/i.test(row.name)
                        : row.procScheme === schemes[group]
            if (!matches) continue
            const blockName = row.blockName ?? ''
            const key = JSON.stringify([row.name, row.pointNo, row.targetNo, blockName])
            const unit = row.unit?.trim() || archiveUnits.get(row.originalName ?? row.name)
            const byUnit = result.get(key) ?? new Map<string | undefined, ParameterSeries>()
            const item = byUnit.get(unit) ?? {
                key,
                label: `${row.name} ${row.pointNo}-${row.targetNo + 1} — ${blockName || 'блок не указан'}`,
                pointNo: row.pointNo,
                targetNo: row.targetNo,
                name: row.name,
                unit,
                points: [],
            }
            byUnit.set(unit, item)
            result.set(key, byUnit)
            if (row.value != null && row.value !== -1 && row.value !== -2) {
                item.failureDate = failureDate(row.failTimeOleDate)
                appendPoint(item, {runId: run.id, time, micros, index, value: row.value})
            }
        }
    }
    // У однородного ряда сохраняем ключ из настроек. При разных единицах
    // прежний ключ уже не определяет, какой из рядов выбрал оператор.
    const series = [...result.values()].flatMap((byUnit) => {
        // Пропуск без единицы не создаёт вторую шкалу и не меняет ключ ряда.
        if (byUnit.size > 1 && !byUnit.get(undefined)?.points.length) byUnit.delete(undefined)
        const mixed = byUnit.size > 1
        return [...byUnit.values()].map((item) => {
            const suffix = mixed && item.unit ? `, ${item.unit}` : ''
            return {
                ...item,
                key: mixed ? JSON.stringify([item.key, item.unit ?? null]) : item.key,
                label: item.label + suffix,
                shortLabel: `${item.name} ${item.pointNo}${suffix}`,
            }
        })
    })
    return series.sort(
        (a, b) =>
            a.pointNo - b.pointNo || a.name.localeCompare(b.name, 'ru') || a.targetNo - b.targetNo,
    )
}

/** Собирает состояния из архивов без объединения различных блоков. */
export function trendDefectOptions(
    runs: Array<{id: number; ts: string; legacyDiagnosisArchiveStates: unknown[] | null}>,
) {
    const schema = z.object({
        diagnosisStateName: z.string().min(1),
        diagnosisStateBlockName: z.string().nullable(),
        diagnosisStateBlockDisplayName: z.string().trim().min(1).optional().catch(undefined),
        diagnosisStatePointNo: z.number().int().nonnegative().nullable().optional(),
        strength: z.number().nonnegative().nullish().catch(null),
        failTimeOleDate: z.number().nullish().catch(null),
    })
    const result = new Map<string, TrendSeries & {name: string}>()
    for (const [index, {run, time, micros}] of chronological(runs, (row) => row.ts).entries()) {
        for (const raw of run.legacyDiagnosisArchiveStates ?? []) {
            const parsed = schema.safeParse(raw)
            if (!parsed.success) continue
            const row = parsed.data
            const name = row.diagnosisStateName
            const blockName =
                row.diagnosisStateBlockDisplayName ?? row.diagnosisStateBlockName ?? ''
            const pointNo = row.diagnosisStatePointNo || null
            const key = JSON.stringify([name, blockName, pointNo])
            const item = result.get(key) ?? {
                key,
                name,
                label: `${name} — ${blockName || 'блок не указан'}, ${pointNo ? `опора ${pointNo}` : 'опора не указана'}`,
                points: [],
            }
            result.set(key, item)
            if (row.strength != null) {
                item.failureDate = failureDate(row.failTimeOleDate)
                appendPoint(item, {runId: run.id, time, micros, index, value: row.strength})
            }
        }
    }
    return [...result.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}
