import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi, RequestContextChangedError} from '@/shared/api'

import type {Diagnosis} from '../model/diagnosis'
import {diagnosisSpinFrequencies} from './diagnosis-spin-frequencies'
import {bindParameterPoints} from './parameter-points'

const record = z.record(z.string(), z.unknown())
const positive = (n: unknown): n is number =>
    typeof n === 'number' && Number.isSafeInteger(n) && n > 0

// В сохранённом результате встречаются три варианта имён полей putDiagnosticHistory.
function parameters(raw: unknown) {
    if (!Array.isArray(raw)) return []
    return raw.flatMap((item: unknown) => {
        const row = record.safeParse(item).data
        if (!row) return []
        const order = row.archiveOrder ?? row.ArchiveOrder ?? row.archive_order
        const pointNo = row.pointNo ?? row.PointNo ?? row.ptNo ?? row.PtNo ?? row.pt_no
        const name = row.originalName ?? row.name ?? row.Name
        const value = row.value ?? row.Value ?? row.dValue ?? row.DValue ?? row.d_value
        const kind = row.rowKind ?? row.RowKind ?? row.row_kind
        if (
            typeof pointNo !== 'number' ||
            !Number.isSafeInteger(pointNo) ||
            !positive(order) ||
            typeof name !== 'string' ||
            typeof value !== 'number' ||
            !Number.isFinite(value)
        )
            return []
        return [{order, pointNo, name, value, kind}]
    })
}

type Rows = ReturnType<typeof parameters>
type Numbers = Map<number, number | null>

function link(mapping: Numbers, from: number, to: number) {
    mapping.set(from, mapping.has(from) && mapping.get(from) !== to ? null : to)
}

/** Номер строки уникален внутри диагноза. У всех ДП опоры должен быть один новый номер и наоборот. */
function pointNumbers(saved: Rows, current: Rows) {
    const sources = new Map<number, Rows[number]>()
    const archived = new Set(saved.map((row) => row.pointNo))
    const forward: Numbers = new Map()
    const reverse: Numbers = new Map()
    for (const source of saved) {
        const old = sources.get(source.order)
        if (old) {
            forward.set(old.pointNo, null)
            forward.set(source.pointNo, null)
        }
        sources.set(source.order, source)
    }
    const seen = new Set<number>()
    for (const row of current) {
        const source = sources.get(row.order)
        if (!source) continue
        if (
            seen.has(row.order) ||
            source.name !== row.name ||
            source.kind !== row.kind ||
            Math.fround(source.value) !== Math.fround(row.value)
        ) {
            forward.set(source.pointNo, null)
            reverse.set(row.pointNo, null)
        }
        seen.add(row.order)
        link(forward, source.pointNo, row.pointNo)
        link(reverse, row.pointNo, source.pointNo)
    }
    return (old: number) => {
        if (!forward.has(old)) return archived.has(old) || reverse.has(old) ? null : old
        const point = forward.get(old)
        return point && reverse.get(point) === old ? point : null
    }
}

// В старых импортированных результатах без исходного массива ДП сама таблица
// diagnosis_dparam уже хранит текущие номера (CUnit::installVibration, installFreqs).
function directReadings(diagnosis: Diagnosis, rows: Rows): Diagnosis {
    const directions = new Map<string, 'В' | 'Г' | 'О'>([
        ['В.Виброскорость', 'В'],
        ['Г.Виброскорость', 'Г'],
        ['О.Виброскорость', 'О'],
        ['R1.Виброскорость', 'В'],
        ['R2.Виброскорость', 'Г'],
    ] as const)
    const speeds = new Map<string, NonNullable<Diagnosis['vibrations']>[number]>()
    for (const row of rows) {
        const direction = directions.get(row.name)
        if (direction && row.kind === 'Physical')
            speeds.set(row.pointNo + direction, {
                fulcrumNumber: row.pointNo,
                direction,
                value: row.value,
            })
    }
    const frequencies = diagnosisSpinFrequencies(
        {},
        {legacyDParams: rows.filter((r) => r.kind === 'SpinFreq')},
    )
    return {
        ...diagnosis,
        spinFrequencies: frequencies,
        vibrations: [...speeds.values()],
    }
}

/** Для диагноза без ID опор переносит показания схемы на номера архивных ДП после перенумерации. */
export async function archivedSchemeReadings(
    uid: number,
    runId: number,
    diagnosis: Diagnosis,
    rawPayload: unknown,
): Promise<Diagnosis> {
    if (diagnosis.fulcrums) return diagnosis
    return diezApi
        .request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.queryDiagnosticRuns,
                data: {
                    uid,
                    runId,
                    summaryOnly: true,
                    includeDParams: true,
                    includeStates: false,
                    includeCalculationTrace: false,
                },
            },
            (data) => {
                const run = z.tuple([record]).safeParse(data).data?.[0]
                if (
                    !run ||
                    run.uid !== uid ||
                    (run.id !== runId && run.id !== String(runId)) ||
                    (run.legacyDParams !== null && !Array.isArray(run.legacyDParams))
                )
                    throw new Error('Некорректный архив параметров диагноза')
                const rows = parameters(run.legacyDParams)
                if (Array.isArray(run.legacyDParams) && rows.length !== run.legacyDParams.length)
                    throw new Error('Некорректная строка архива параметров диагноза')
                const current = rows.filter((row) => row.pointNo > 0)
                const payload = record.safeParse(rawPayload).data
                const saved = parameters(
                    payload?.legacyDParams ?? payload?.LegacyDParams ?? payload?.legacy_dparams,
                ).filter((row) => row.pointNo > 0)
                if (!saved.length)
                    return current.length ? directReadings(diagnosis, current) : diagnosis
                const number = pointNumbers(saved, current)
                const spinFrequencies: Record<number, number> = {}
                for (const [key, value] of Object.entries(diagnosis.spinFrequencies ?? {})) {
                    const point = number(Number(key))
                    if (point) spinFrequencies[point] = value
                }
                const vibrations = diagnosis.vibrations?.flatMap((row) => {
                    const fulcrumNumber = number(row.fulcrumNumber)
                    return fulcrumNumber ? [{...row, fulcrumNumber}] : []
                })
                return {...bindParameterPoints(diagnosis, number), spinFrequencies, vibrations}
            },
        )
        .catch((error: unknown) => {
            if (error instanceof RequestContextChangedError) throw error
            // Без подтверждения номеров нельзя показывать показания на прежних опорах.
            return {
                ...bindParameterPoints(diagnosis, () => null),
                partial: true,
                schemeReadingsUnavailable: true,
                spinFrequencies: {},
                vibrations: [],
            }
        })
}
