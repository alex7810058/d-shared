import {z} from 'zod'

import {diagnosisGroups, type Diagnosis} from '@/entities/diagnosis'

import type {ForecastParameter} from '../api/forecast-dates'
import type {ArchivedDiagnosis, SavedFailureEstimate} from '../model/archive'

/** Сопоставляет параметры с дефектами по исходным номерам опор и именам в снимке диагноза. */
export function groupForecastParameters(blocks: Diagnosis['blocks'], rows: ForecastParameter[]) {
    return blocks.flatMap((block) =>
        block.defects.flatMap((defect) => {
            const items = rows.filter((row) =>
                defect.parameters.some(
                    (p) =>
                        p.source?.pointNo === (row.originalPointNo ?? row.pointNo) &&
                        p.source.targetNo === row.targetNo &&
                        p.source.processorName === (row.originalName ?? row.name),
                ),
            )
            return items.length ? [{label: block.name + ' · ' + defect.name, items}] : []
        }),
    )
}

const archiveState = z.object({
    diagnosisStateName: z.string().trim().min(1),
    diagnosisStateBlockName: z.string().trim().nullish(),
    diagnosisStateId: z.number().int().nullish(),
    diagnosisArchiveOrder: z.number().int().nullish(),
    configuredStateOffset: z.int().nullish().catch(null),
    probabilityPercent: z.number().nullish().catch(null),
    strength: z.number().nullish().catch(null),
})

const snapshotState = archiveState.pick({
    diagnosisStateId: true,
    diagnosisStateName: true,
    diagnosisArchiveOrder: true,
})

const failureEstimateObject = z.record(z.string(), z.unknown())
const failureDate = z.iso.datetime({offset: true})
const failureSourceName = z.string().trim().min(1)

function parseFailureEstimate(value: unknown): SavedFailureEstimate {
    if (value == null) return {status: 'absent'}

    const parsed = failureEstimateObject.safeParse(value)
    if (!parsed.success) return {status: 'unavailable'}

    const read = (key: string, alternate: string) => parsed.data[key] ?? parsed.data[alternate]
    const isSupported = read('isSupported', 'IsSupported')
    const status = read('status', 'Status')
    if (isSupported === false) return {status: 'unavailable'}
    if (status === 'AlreadyFailed') return {status: 'alreadyFailed'}

    const source = read('sourceKind', 'SourceKind')
    if (isSupported !== true || status !== 'Predicted' || (source !== 'DS' && source !== 'DP'))
        return {status: 'unavailable'}

    const name = failureSourceName.safeParse(read('sourceName', 'SourceName')).data ?? null
    const date = failureDate.safeParse(read('failureDate', 'FailureDate')).data ?? null
    const threshold =
        source === 'DS'
            ? read('failureStrength', 'FailureStrength')
            : read('failureValue', 'FailureValue')
    return {
        status: 'predicted',
        source,
        name,
        date: date && Number.isFinite(Date.parse(date)) ? date : null,
        threshold: z.number().safeParse(threshold).data ?? null,
    }
}

function mergeBlocks(
    blocks: Diagnosis['blocks'],
    archive: unknown,
    snapshot: unknown[],
    configuration: unknown,
) {
    const groups = diagnosisGroups(
        configuration,
        blocks.map((block) => ({...block, defects: [...block.defects]})),
    )
    const archived = (Array.isArray(archive) ? archive : []).flatMap((raw: unknown) => {
        const parsed = archiveState.safeParse(raw)
        return parsed.success ? [parsed.data] : []
    })
    const represented = new Set<(typeof archived)[number]>()
    for (const raw of snapshot) {
        const parsed = snapshotState.safeParse(raw)
        if (!parsed.success || parsed.data.diagnosisStateId == null) continue
        const state = parsed.data
        const matches = archived.filter((row) => row.diagnosisStateId === state.diagnosisStateId)
        const ordered = matches.filter(
            (row) => row.diagnosisArchiveOrder === state.diagnosisArchiveOrder,
        )
        const match =
            ordered.length === 1 ? ordered[0] : matches.length === 1 ? matches[0] : undefined
        if (match) represented.add(match)
    }
    for (const state of archived) {
        if (represented.has(state)) continue
        const {block, identity} = groups.defectAt(
            state.configuredStateOffset,
            state.diagnosisStateBlockName || null,
        )
        block.defects.push({
            ...identity,
            name: state.diagnosisStateName,
            probability: state.probabilityPercent ?? null,
            strength: state.strength ?? null,
            parameters: [],
        })
    }
    return {
        blocks: groups.orderedBlocks(),
        hasArchiveOnlyDefects: archived.length > represented.size,
    }
}

/** Дополняет диагноз сохранёнными строками и оставляет неподтверждённые связи пустыми. */
export function completeArchive(
    diagnosis: Diagnosis,
    archive: {
        legacyStates: unknown[]
        legacyDiagnosisArchiveStates: unknown
        legacyFailurePrognosis: unknown
        configurationSnapshot?: unknown
    },
    missingSnapshot: boolean,
): ArchivedDiagnosis {
    const {blocks, hasArchiveOnlyDefects} = mergeBlocks(
        diagnosis.blocks,
        archive.legacyDiagnosisArchiveStates,
        archive.legacyStates,
        archive.configurationSnapshot,
    )
    return {
        blocks,
        partial: diagnosis.partial || missingSnapshot || hasArchiveOnlyDefects,
        failureEstimate: parseFailureEstimate(archive.legacyFailurePrognosis),
    }
}
