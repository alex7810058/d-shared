import type {SpectraEntry} from '@/features/measurement-selection'

/** Проверяет совместимость одной записи с референсной. */
function isCompatibleWithReference(item: SpectraEntry, reference: SpectraEntry): boolean {
    return (
        item.recordKind === 'vector' &&
        item.acsType === reference.acsType &&
        item.acsMode === reference.acsMode &&
        item.scale === reference.scale &&
        item.units === reference.units
    )
}

/**
 * Возвращает новые записи, если весь добавляемый набор совместим для просмотра.
 * Проверяет согласованность как кандидатов, так и уже выбранных записей.
 */
export function getCompatibleAcousticAdditions(
    chosen: SpectraEntry[],
    candidates: SpectraEntry[],
): SpectraEntry[] {
    const chosenKeys = new Set(chosen.map(({key}) => key))
    const additions = candidates.filter(({key}) => !chosenKeys.has(key))
    if (additions.length === 0) return []

    const reference = chosen[0] ?? additions[0]
    if (!reference) return []

    // Уже выбранные записи должны быть совместимы между собой
    if (!chosen.every((item) => isCompatibleWithReference(item, reference))) return []

    // Все добавляемые записи должны быть совместимы с референсной
    const compatibleAdditions = additions.filter((item) =>
        isCompatibleWithReference(item, reference),
    )
    if (compatibleAdditions.length !== additions.length) return []

    return compatibleAdditions
}
