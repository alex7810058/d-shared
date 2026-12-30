import type {EquipmentRecord} from '../model/equipment'

export type UnitTreeDragSource = Pick<EquipmentRecord, 'id' | 'parentId'>

export type UnitTreeDrop = {
    id: string
    position: 'first' | 'before' | 'after'
    placementNodeId: string | null
}

export type UnitTreeMoveRequest = {
    mode: 'modern-placement-explicit-order-v1'
    unitId: number
    targetPlacementId: number
    afterUnitId: number | null
    explicitDestinationOrderAfter: number[]
    explicitSourceOrderAfter?: number[]
}

function placementId(id: string | null) {
    if (!id?.startsWith('placement:')) return null
    const value = Number(id.slice('placement:'.length))
    return Number.isSafeInteger(value) && value > 0 ? value : null
}

/** Строит полный порядок из актуального списка, сохраняя видимую очерёдность при равных индексах. */
export function buildUnitTreeMove(
    units: EquipmentRecord[],
    dragged: UnitTreeDragSource,
    drop: UnitTreeDrop,
    visibleUnits: EquipmentRecord[] = units,
) {
    const draggedId = dragged.id
    const unit = units.find((record) => record.id === draggedId)
    const anchor =
        drop.position === 'first' ? undefined : units.find((record) => record.id === drop.id)
    const sourcePlacementId = placementId(unit?.parentId ?? null)
    const targetPlacementId = placementId(drop.placementNodeId)
    if (
        !unit ||
        !sourcePlacementId ||
        !targetPlacementId ||
        draggedId === drop.id ||
        unit.parentId !== dragged.parentId ||
        (drop.position !== 'first' && anchor?.parentId !== drop.placementNodeId)
    )
        return null

    const visibleOrder = new Map(visibleUnits.map((record, index) => [record.id, index]))
    function siblings(id: number) {
        return units
            .filter((record) => record.parentId === 'placement:' + id)
            .sort(
                (a, b) =>
                    (a.order ?? 0) - (b.order ?? 0) ||
                    (visibleOrder.get(a.id) ?? Infinity) - (visibleOrder.get(b.id) ?? Infinity),
            )
    }

    const samePlacement = sourcePlacementId === targetPlacementId
    const sourceBefore = siblings(sourcePlacementId)
    const destinationBefore = samePlacement ? sourceBefore : siblings(targetPlacementId)
    const destination = destinationBefore.filter((record) => record.id !== draggedId)
    const anchorIndex = anchor ? destination.indexOf(anchor) : -1
    if (anchor && anchorIndex < 0) return null
    const insertIndex = anchorIndex + (drop.position === 'before' ? 0 : 1)
    destination.splice(insertIndex, 0, unit)
    const source = samePlacement
        ? destination
        : sourceBefore.filter((record) => record.id !== draggedId)
    const id = (record: EquipmentRecord) => Number(record.sourceId)
    const destinationOrder = destination.map(id)
    const request: UnitTreeMoveRequest = {
        mode: 'modern-placement-explicit-order-v1',
        unitId: id(unit),
        targetPlacementId,
        afterUnitId: destinationOrder[insertIndex - 1] ?? null,
        explicitDestinationOrderAfter: destinationOrder,
        ...(source !== destination && {explicitSourceOrderAfter: source.map(id)}),
    }
    if (
        [...source, ...destination].some(
            (record) => !Number.isSafeInteger(id(record)) || id(record) < 1,
        )
    ) {
        return null
    }
    return {
        request,
        unit,
        sourcePlacementId,
        sourceBefore: sourceBefore.map(id),
        destinationBefore: destinationBefore.map(id),
    }
}

/** Подставляет названия для строк предпросмотра в порядке из ответа API. */
export function getUnitMovePreviewLabels(
    units: EquipmentRecord[],
    placements: EquipmentRecord[],
    destinationId: number,
    destinationOrder: number[],
) {
    const names = new Map(units.map((unit) => [Number(unit.sourceId), unit.name]))
    const destination = placements.find((placement) => Number(placement.sourceId) === destinationId)
    return {
        destinationName: destination?.name ?? String(destinationId),
        destinationUnits: destinationOrder.map((id) => ({id, name: names.get(id) ?? String(id)})),
    }
}
