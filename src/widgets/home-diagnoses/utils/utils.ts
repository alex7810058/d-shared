import type {TemporaryHighLimit} from '@/entities/diagnosis'

import type {ParameterActivity} from '../api/parameter-activity'
import type {Diagnosis, DiagnosisParameter, SchemeTarget} from '../model/diagnosis'
export type DefectFilter = 'all' | 'identified' | 'no-data'
export type DefectSort = 'default' | 'strength' | 'probability'
/** Отбирает и сортирует сохранённые дефекты без изменения исходного диагноза. */
export function filterDiagnosisBlocks(
    blocks: Diagnosis['blocks'],
    filter: DefectFilter,
    search: string,
    sort: DefectSort,
    isForecast = false,
): Diagnosis['blocks'] {
    const needle = search.trim().toLocaleLowerCase('ru-RU')
    return blocks
        .map((block) => {
            const defects = block.defects.filter((defect) => {
                const status = defect.status ?? 'no-data'
                return (
                    (filter === 'all' ||
                        (filter === 'identified'
                            ? (status === 'warning' || status === 'emergency') &&
                              (isForecast || defect.probabilityLevel !== 0)
                            : defect.hasEnoughData === false || status === 'no-data')) &&
                    defect.name.toLocaleLowerCase('ru-RU').includes(needle)
                )
            })
            if (sort !== 'default')
                defects.sort((a, b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity))
            return {...block, defects}
        })
        .filter((block) => block.defects.length > 0)
}

/** Для старых диагнозов без ID опоры допускает только единственное совпадение по номеру. */
export function findParameterActivity(
    source: DiagnosisParameter['source'],
    rows: ParameterActivity[] | undefined,
) {
    if (!source || !rows) return undefined
    const matches = rows.filter(
        (row) =>
            row.processorName === source.processorName.trim() &&
            (source.fulcrumId
                ? row.fulcrumId === source.fulcrumId
                : row.pointNo === source.pointNo) &&
            row.targetNo === source.targetNo &&
            (source.referenceParameterId === undefined ||
                row.referenceParameterId === source.referenceParameterId),
    )
    return matches.length === 1 ? matches[0] : undefined
}

/** Сопоставляет уставку с параметром и его целью на одной или всех опорах. */
export function matchesHighLimit(
    item: TemporaryHighLimit | ParameterActivity,
    row: ParameterActivity,
    wholeUnit: boolean,
) {
    return (
        item.referenceParameterId === row.referenceParameterId &&
        item.targetNo === row.targetNo &&
        (wholeUnit || item.fulcrumId === row.fulcrumId)
    )
}

/** Заменяет временные уставки выбранного ДП или снимает их после сохранения постоянной. */
export function updateTemporaryHighLimits(
    current: TemporaryHighLimit[],
    rows: ParameterActivity[],
    row: ParameterActivity,
    wholeUnit: boolean,
    highLimit: number | null,
): TemporaryHighLimit[] {
    const remaining = current.filter((item) => !matchesHighLimit(item, row, wholeUnit))
    if (highLimit === null) return remaining
    const selected = rows.filter(
        (p) => !p.reason && p.highLimit !== undefined && matchesHighLimit(p, row, wholeUnit),
    )
    return [
        ...remaining,
        ...selected.map(({fulcrumId, referenceParameterId, targetNo}) => ({
            fulcrumId,
            referenceParameterId,
            targetNo,
            highLimit,
        })),
    ]
}

/** Различает выбор по месту измерения и по цели диагностического параметра. */
export function parametersForSelection(
    parameters: DiagnosisParameter[],
    selected: {all: boolean; target: SchemeTarget; number?: number},
) {
    const matches = parameters.filter((p) => {
        if (!selected.all)
            return (
                p.schemeTarget?.kind === selected.target.kind &&
                p.schemeTarget.id === selected.target.id
            )
        return p.source?.fulcrumId
            ? p.source.fulcrumId === selected.target.id
            : selected.number != null && (p.source?.pointNo ?? p.fulcrumNumber) === selected.number
    })
    // Составной ДП может повторно рассчитывать один и тот же исходный параметр.
    // В списке опоры оставляем один экземпляр, сохраняя различающиеся результаты.
    const indexes = new Map<string, number>()
    const result: DiagnosisParameter[] = []
    for (const p of matches) {
        const source = p.source
        if (!source?.fulcrumId || source.referenceParameterId == null) {
            result.push(p)
            continue
        }
        const key = JSON.stringify([
            source.fulcrumId,
            source.referenceParameterId,
            source.targetNo,
            p.name,
            p.value,
            p.low,
            p.high,
            p.state,
            p.enabled === false,
        ])
        const index = indexes.get(key)
        if (index == null) {
            indexes.set(key, result.length)
            result.push(p)
        } else if (result[index]?.enabled == null && p.enabled === true) result[index] = p
    }
    return result
}
