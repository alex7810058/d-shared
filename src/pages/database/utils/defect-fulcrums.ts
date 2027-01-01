import type {AggregateDraft} from '../api/aggregate-draft-api'
import {nestedItems} from './nested-elements'
import {referenceValue, textValue, type DraftItem} from './utils'

/** Возвращает опоры дефекта в порядке их назначения. */
export function defectFulcrumIds(item: DraftItem): string[] {
    const value = item.fulcrumIds
    return Array.isArray(value) ? value.map(String) : []
}

/** Снимает ссылки на удалённые опоры, сохраняя владельца дефекта. */
export function unlinkDefectFulcrums(item: DraftItem, removed: ReadonlySet<string>) {
    if (item.id === '__fp__') return item
    const ids = defectFulcrumIds(item)
    const kept = ids.filter((id) => !removed.has(id))
    if (kept.length === ids.length) return item
    return {...item, fulcrumIds: kept}
}

/** Самостоятельные рабочие ДС не дублируют карточки редактора. */
export function independentStates(unit: AggregateDraft) {
    const model = unit.diagnosticStatesForCheck
    return model && typeof model === 'object' && 'items' in model ? nestedItems(model.items) : []
}

/** У блока удаляются все его ДС, у отдельной опоры — только связанные ДС своего блока. */
export function removeFulcrumAssignments(
    unit: AggregateDraft,
    removed: ReadonlySet<string>,
    block: string,
    wholeBlock = false,
) {
    const update = (rows: DraftItem[], owner: 'block' | 'blockId') =>
        rows.flatMap((row) => {
            if (!row || typeof row !== 'object' || row.id === '__fp__') return [row]
            if (
                block &&
                referenceValue(row[owner]) === block &&
                (wholeBlock || defectFulcrumIds(row).some((id) => removed.has(id)))
            )
                return []
            return [unlinkDefectFulcrums(row, removed)]
        })
    const model = unit.diagnosticStatesForCheck
    return {
        ...(Array.isArray(unit.possible_defects) && {
            possible_defects: update(unit.possible_defects, 'block'),
        }),
        ...(model && typeof model === 'object' && 'items' in model && Array.isArray(model.items)
            ? {diagnosticStatesForCheck: {...model, items: update(model.items, 'blockId')}}
            : {}),
    }
}

/** Читает номер из подписи, созданной при назначении временной опоры. */
export function assignedFulcrumNumber(name: string) {
    return / на опоре (\d+)$/.exec(name)?.[1]
}

/** Заменяет привязки и обновляет только автоматически добавляемый суффикс названия. */
export function defectFulcrumPatch(
    item: DraftItem,
    ids: string[],
    fulcrumNumber: (id: string) => string,
    savedPoints?: readonly DraftItem[],
) {
    const name = textValue(item.name)
    const current = defectFulcrumIds(item)
    const previous = current.length === 1 ? current[0] : undefined
    // Пока новая опора открыта, её номер может измениться между двумя назначениями.
    // Снимаем подпись с номером на момент назначения, а новую строим по текущему.
    const temporary = previous && savedPoints && !savedPoints.some((row) => row.id === previous)
    const assigned = temporary ? assignedFulcrumNumber(name) : undefined
    const suffix = previous ? ` на опоре ${assigned ?? fulcrumNumber(previous)}` : ''
    const base = suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name
    return {
        fulcrumIds: [...ids],
        name: ids.length === 1 ? `${base} на опоре ${fulcrumNumber(ids[0]!)}` : base,
    }
}
