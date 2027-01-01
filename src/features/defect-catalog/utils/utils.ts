import {
    parameterName,
    parameterRuntimeId,
    referenceDefectError,
    type CatalogItem,
    type readDefectCardRules,
} from '@/entities/catalog'
import {repairWorkName} from '@/features/repair-work-editor'

import type {DefectRuleFields, InitialPositions} from '../model/defect-rule'

/** Назначает номер черновика, который не совпадает с номерами сохранённых записей. */
export function nextDraftOrdinal(
    saved: ReadonlyArray<{ordinal: number}> = [],
    draft: ReadonlyArray<{ordinal: number}>,
) {
    return (
        Math.max(0, ...saved.map(({ordinal}) => ordinal), ...draft.map(({ordinal}) => ordinal)) + 1
    )
}

/** Возвращает подпись работы с одним кодом для списков редактора. */
export function repairWorkLabel(work: CatalogItem) {
    if (!work.ciid) return work.name
    const code = work.ciid.endsWith('.') ? work.ciid : work.ciid + '.'
    return `${code} ${repairWorkName(work)}`
}

/** Ищет все рекомендации по точному коду, затем допускает завершающую точку в сохранённом коде. */
export function findRepairWorksByCode(repairs: CatalogItem[], code: string | number) {
    let matches = repairs.filter((work) => work.ciid === String(code))
    if (!matches.length && typeof code === 'string' && code.endsWith('.')) {
        matches = repairs.filter((work) => work.ciid === code.slice(0, -1))
    }
    return matches
}

/** Оставляет для правила только параметры с однозначным кодом и расчётным номером. */
export function availableRuleParameters(items: CatalogItem[]) {
    const counts = new Map<string, number>()
    for (const {ciid} of items) {
        if (ciid) counts.set(ciid, (counts.get(ciid) ?? 0) + 1)
    }
    const runtimeCounts = new Map<number, number>()
    const candidates = items.flatMap((item) => {
        const referenceParameterId = parameterRuntimeId(item)
        if (referenceParameterId === undefined) return []
        runtimeCounts.set(referenceParameterId, (runtimeCounts.get(referenceParameterId) ?? 0) + 1)
        if (!item.ciid || counts.get(item.ciid) !== 1) return []
        return [
            {
                id: item.id,
                name: item.name,
                referenceParameterId,
                referenceParameterName: parameterName(item),
            },
        ]
    })
    return candidates.filter(
        ({referenceParameterId}) => runtimeCounts.get(referenceParameterId) === 1,
    )
}

/** Формирует строки в порядке отметки. При исчезновении параметра отменяет весь набор. */
export function selectedRuleLocators(
    available: ReturnType<typeof availableRuleParameters>,
    selected: ReadonlySet<number>,
    {support, element, negated}: InitialPositions,
    firstOrdinal: number,
) {
    const byId = new Map(available.map((item) => [item.id, item]))
    const rows: DefectRuleFields['associations'][number]['locators'] = []
    for (const id of selected) {
        const item = byId.get(id)
        if (!item) return
        rows.push({
            ordinal: firstOrdinal + rows.length,
            referenceParameterId: item.referenceParameterId,
            referenceParameterName: item.referenceParameterName,
            logicalFulcrumIndex: support - 1,
            targetNumber: element - 1,
            negated,
            enabled: true,
        })
    }
    return rows
}

/** Разделяет код и название в таблице, сохраняя исходную подпись для рабочей базы. */
export function previewRepairWorks(
    codes: unknown,
    saved: {id: string | number; name: string}[],
    repairs: CatalogItem[],
    fromRule: boolean,
) {
    if (!Array.isArray(codes)) return saved.map((row) => ({...row, code: '—', title: row.name}))
    return codes.flatMap((id: unknown) => {
        if (typeof id !== 'string' && typeof id !== 'number') return []
        // Число в старой карточке обозначает ID записи, в правиле — код работы.
        const byId = typeof id === 'number' && !fromRule
        const matches = byId
            ? repairs.filter((row) => row.id === id)
            : findRepairWorksByCode(repairs, id)
        const fallback = saved.find((row) => row.id === id)?.name
        return (matches.length ? matches : [undefined]).map((work) => ({
            id,
            name: work?.name ?? fallback ?? String(id),
            code: byId ? (work?.ciid ?? '—') : String(id),
            title: work ? repairWorkName(work) : (fallback ?? (byId ? 'ID ' + id : '—')),
        }))
    })
}

/** Сопоставляет исходные коды черновика с записями до обновления справочника. */
export function repairAssignmentRows(codes: string[], repairs: CatalogItem[]) {
    return codes.flatMap((code) => {
        const matches = findRepairWorksByCode(repairs, code)
        return (matches.length ? matches : [undefined]).map((item) => ({
            code,
            name: item ? repairWorkName(item) : '—',
            workId: item?.id,
        }))
    })
}

type Snapshot = Awaited<ReturnType<typeof readDefectCardRules>> | undefined

/** Возвращает идентификаторы только для подтверждённой одиночной связи. */
export function singleDefect(snapshot: Snapshot) {
    const sha = snapshot?.graphSemanticSha256
    const sourceId = snapshot?.sourceIds[0]
    if (
        snapshot?.linkOrigin !== 'legacy-single' ||
        !snapshot.shaParityVerified ||
        !sourceId ||
        !sha ||
        !/^[a-f0-9]{64}$/i.test(sha)
    )
        return
    return {catalogItemId: snapshot.catalogItemId, sourceId, expectedSemanticSha256: sha}
}

/** Определяет отказ сервера из-за устаревшей контрольной суммы справочника. */
export function isDefectRuleConflict(error: unknown) {
    return error instanceof Error && /DIAG_DEFECT_GRAPH_CONFLICT\b/.test(error.message)
}

/** При конфликте инструкция по обновлению уже показана рядом с черновиком. */
export function defectRuleError(error: unknown) {
    return isDefectRuleConflict(error) ? 'Справочник изменился.' : referenceDefectError(error)
}
