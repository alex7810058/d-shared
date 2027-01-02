import type {OperationsSpectraEntry} from '../model/canonical-acoustics'

function hasSameSource(
    item: OperationsSpectraEntry,
    reference: OperationsSpectraEntry,
): boolean {
    if (item.source !== reference.source || item.period.source !== reference.period.source) {
        return false
    }
    if (item.source === 'savedMeasurements') {
        if (
            item.period.source !== 'savedMeasurements' ||
            reference.period.source !== 'savedMeasurements' ||
            !item.period.unitId ||
            !reference.period.unitId
        ) {
            return false
        }
        return item.period.unitId === reference.period.unitId
    }
    return true
}

/** Проверяет совместимость одной записи с референсной. */
function isCompatibleWithReference(
    item: OperationsSpectraEntry,
    reference: OperationsSpectraEntry,
): boolean {
    return (
        hasSameSource(item, reference) &&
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
    chosen: OperationsSpectraEntry[],
    candidates: OperationsSpectraEntry[],
): OperationsSpectraEntry[] {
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
