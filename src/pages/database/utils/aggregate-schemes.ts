import {schemeElements} from '@/entities/aggregate'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import type {SchemeKind, SchemeMode} from '../model/schemes'
import {removeSchemeTextPlacements, setSchemeTexts} from './scheme-texts'
import {itemBlock, referenceValue, textValue, type DraftItem} from './utils'

export {schemeElements, schemeElementName} from '@/entities/aggregate'

/** Возвращает отсортированный список, не изменяя коллекции черновика. */
export function sortedSchemeElements(unit: AggregateDraft, mode: SchemeMode): DraftItem[] {
    const rows = schemeElements(unit, mode)
    return mode === 'shaft' || mode === 'fulcrum'
        ? rows.sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0))
        : rows
}

/** Обновляет параметры ссылки при выборе элемента схемы. */
export function selectSchemeElementParams(
    current: URLSearchParams,
    unit: AggregateDraft,
    mode: SchemeMode,
    item: DraftItem,
): URLSearchParams {
    const next = new URLSearchParams(current)
    next.delete('dbSchemeElement')
    next.set(`dbSchemeElement_${mode}`, item.id)
    const shaft =
        mode === 'supplement'
            ? unit.shafts.find((row) => row.id === referenceValue(item.shaft))
            : undefined
    const block =
        mode === 'fulcrum'
            ? itemBlock(unit, item)
            : mode === 'supplement'
              ? textValue(shaft?.block) || referenceValue(item.block)
              : referenceValue(item.block)
    if (mode !== 'text') {
        if (unit.blocks.some((row) => row.id === block)) next.set('dbBlock', block)
        next.set(
            'dbTab',
            mode === 'shaft' || mode === 'supplement'
                ? 'shafts'
                : mode === 'fulcrum'
                  ? 'fulcrums'
                  : 'transmissions',
        )
    }
    return next
}

/** Обновляет пометки в обеих поддерживаемых формах черновика. */
export function withSchemeTexts(unit: AggregateDraft, texts: DraftItem[]): AggregateDraft {
    return {
        ...unit,
        shafts: setSchemeTexts(unit.shafts, texts),
        ...(Array.isArray(unit.texts) ? {texts} : {}),
    }
}

/** Очищает разметку удаляемой схемы в черновике, включая старый формат размещений опор. */
export function withoutSchemeMarkup(unit: AggregateDraft, scheme: SchemeKind): AggregateDraft {
    function clearPlacement(value: unknown): unknown {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return value
        const placement = {...(value as Record<string, unknown>)}
        delete placement[scheme]
        if (
            placement.notes &&
            typeof placement.notes === 'object' &&
            !Array.isArray(placement.notes)
        ) {
            const notes = {...(placement.notes as Record<string, unknown>)}
            delete notes[scheme]
            placement.notes = notes
        }
        return placement
    }
    const clearRow = (row: DraftItem) =>
        'placement' in row ? {...row, placement: clearPlacement(row.placement)} : row
    const next = withSchemeTexts(
        unit,
        removeSchemeTextPlacements(schemeElements(unit, 'text'), scheme),
    )
    return {
        ...next,
        blocks: next.blocks.map(clearRow),
        fulcrums: next.fulcrums.map(clearRow),
        transmissions: next.transmissions.map(clearRow),
        ...(Array.isArray(next.supplements) ? {supplements: next.supplements.map(clearRow)} : {}),
        shafts: next.shafts.map((row) => {
            const entries = row._fulcrum_placements
            if (
                row.id !== '__fp__' ||
                !entries ||
                typeof entries !== 'object' ||
                Array.isArray(entries)
            )
                return clearRow(row)
            return {
                ...row,
                _fulcrum_placements: Object.fromEntries(
                    Object.entries(entries).map(([id, entry]) => [
                        id,
                        entry && typeof entry === 'object' && 'placement' in entry
                            ? {...entry, placement: clearPlacement(entry.placement)}
                            : clearPlacement(entry),
                    ]),
                ),
            }
        }),
    }
}

/** Заменяет свойства одной пометки, сохраняя остальные элементы. */
export function patchSchemeText(
    texts: DraftItem[],
    id: string,
    patch: Record<string, unknown>,
): DraftItem[] {
    return texts.map((item) => (item.id === id ? {...item, ...patch} : item))
}

/** Возвращает размещения пометки независимо от исходной формы значения. */
export function schemePlacements(item: DraftItem): object {
    return item.placement && typeof item.placement === 'object' ? item.placement : {}
}

/** Подготавливает размещение пометки на выбранной схеме. */
export function schemePlacementPatch(
    item: DraftItem,
    scheme: SchemeKind,
    placement: string | null,
): Record<string, unknown> {
    return {placement: {...schemePlacements(item), [scheme]: placement}}
}

/** Сохраняет размещение опоры в служебной записи, не затрагивая другие данные маркера. */
export function withFulcrumSchemePlacement(
    unit: AggregateDraft,
    id: string,
    placement: object,
): AggregateDraft {
    const marker = unit.shafts.find((row) => row.id === '__fp__')
    const raw = marker?._fulcrum_placements
    const entries =
        raw && typeof raw === 'object' && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : {}
    const old = entries[id]
    const entry =
        old && typeof old === 'object' && !Array.isArray(old)
            ? (old as Record<string, unknown>)
            : {}
    const normalized = 'placement' in entry || 'number' in entry ? entry : {}
    const next = {
        ...(marker ?? {id: '__fp__'}),
        _fulcrum_placements: {...entries, [id]: {...normalized, placement}},
    }
    return {
        ...unit,
        shafts: marker
            ? unit.shafts.map((row) => (row.id === '__fp__' ? next : row))
            : [...unit.shafts, next],
    }
}

/** Правит только заданные свойства выноски одного вида схемы. */
export function withNoteChange(
    unit: AggregateDraft,
    item: DraftItem,
    key: SchemeKind,
    change: {dx: number; dy: number} | {showArrow: boolean},
) {
    const placement = schemePlacements(item)
    const notes =
        'notes' in placement &&
        placement.notes &&
        typeof placement.notes === 'object' &&
        !Array.isArray(placement.notes)
            ? (placement.notes as Record<string, unknown>)
            : {}
    const previous = notes[key]
    const nextPlacement = {
        ...placement,
        notes: {
            ...notes,
            [key]: {
                ...(previous && typeof previous === 'object' ? previous : {}),
                ...change,
            },
        },
    }
    const next = {
        ...unit,
        fulcrums: unit.fulcrums.map((row) =>
            row.id === item.id ? {...row, placement: nextPlacement} : row,
        ),
    }
    return withFulcrumSchemePlacement(next, item.id, nextPlacement)
}

/** Читает изображение схемы из загруженного состояния или черновика. */
export function schemeImage(
    unit: AggregateDraft,
    scheme: SchemeKind,
    images?: Record<SchemeKind, string>,
): string {
    const value =
        images?.[scheme] ??
        textValue(unit[scheme === 'functional' ? 'pic_functional' : 'pic_cinematic'])
    return /^data:image\/(?:png|jpeg|webp|gif|bmp|svg\+xml);base64,/.test(value) ? value : ''
}
