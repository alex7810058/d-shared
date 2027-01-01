import type {AggregateDraft} from '../api/aggregate-draft-api'
import {sameConfiguration} from './configuration'
import {
    assignedFulcrumNumber,
    defectFulcrumIds,
    defectFulcrumPatch,
    unlinkDefectFulcrums,
} from './defect-fulcrums'
import {withoutFulcrumPlacements} from './draft-remove-item'
import {bearingFulcrumId, nestedItems} from './nested-elements'
import {textValue} from './utils'

// Если опору заменили временной, возвращаем её на прежнее место. Явно переназначенные
// соседние опоры сохраняют свой порядок. Удалённые отдельно опоры не возвращаем.
function restoreOrder(saved: string[], remaining: string[]) {
    const ids = [...remaining]
    for (const [index, id] of saved.entries()) {
        if (ids.includes(id)) continue
        const after = saved.slice(index + 1).find((key) => ids.includes(key))
        if (after) ids.splice(ids.indexOf(after), 0, id)
        else ids.splice(index, 0, id)
    }
    return ids
}

/** Отменяет добавление опор без каскадного удаления сохранённых назначений. */
export function cancelNewFulcrums(
    unit: AggregateDraft,
    created: ReadonlySet<string>,
    added: AggregateDraft,
) {
    const next: AggregateDraft = {
        ...unit,
        fulcrums: unit.fulcrums.filter((row) => !created.has(row.id)),
        shafts: withoutFulcrumPlacements(unit.shafts, created, added.shafts),
    }
    if (Array.isArray(unit.bearings)) {
        const bearings = unit.bearings.filter((item) => !created.has(bearingFulcrumId(item)))
        next.bearings = !bearings.length && added.bearings == null ? added.bearings : bearings
    }
    if (!Array.isArray(unit.possible_defects)) return next
    const previous = new Map(nestedItems(added.possible_defects).map((row) => [row.id, row]))
    const numbers = new Map(unit.fulcrums.map((row) => [row.id, textValue(row.number)]))
    const number = (id: string) => numbers.get(id) ?? ''
    const initialNumbers = new Map(added.fulcrums.map((row) => [row.id, textValue(row.number)]))
    next.possible_defects = unit.possible_defects.map((row) => {
        if (!row || typeof row !== 'object') return row
        const kept = unlinkDefectFulcrums(row, created)
        if (kept === row) return row
        const saved = previous.get(row.id)
        const remaining = defectFulcrumIds(kept)
        const ids = saved
            ? restoreOrder(
                  defectFulcrumIds(saved).filter((key) => numbers.has(key) && !created.has(key)),
                  remaining,
              )
            : remaining
        const name = textValue(row.name)
        if (!name) return {...row, fulcrumIds: ids}
        // За время правки опору могли перенумеровать несколько раз. Для отменяемой
        // ссылки берём номер на момент назначения из автоматической подписи.
        const suffix = assignedFulcrumNumber(name)
        const assigned = (key: string) => (created.has(key) && suffix ? suffix : number(key))
        const initial = (key: string) => initialNumbers.get(key) ?? assigned(key)

        if (
            saved &&
            sameConfiguration(ids, defectFulcrumIds(saved)) &&
            [assigned, initial].some(
                (resolve) =>
                    row.name === defectFulcrumPatch(saved, defectFulcrumIds(row), resolve).name,
            )
        )
            return {...row, fulcrumIds: ids, name: saved.name}
        return {...row, ...defectFulcrumPatch(row, ids, assigned)}
    })
    return next
}
