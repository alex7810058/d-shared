/** Строит фильтр для непустого списка номеров каталогов. */
export function catalogItemsFilter(ids: readonly number[]) {
    if (!ids.length || ids.some((id) => !Number.isSafeInteger(id) || id <= 0))
        throw Error('Некорректный идентификатор каталога')
    const sorted = [...new Set(ids)].sort((a, b) => a - b)
    return `catalog_id IN (${sorted.join(',')})`
}
