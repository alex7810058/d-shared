import type {EtalonCard, EtalonSummary} from '@/entities/etalon'
import {machinePatch, storedMachineId} from '@/entities/machine-properties'

import {initialMachine, type CreateValues} from '../model/aggregate-creation'

/** Обновляет начальные свойства при смене эталона и сохраняет введённые имя и код. */
export function creationPreset(
    {name, unitid}: Pick<CreateValues, 'name' | 'unitid'>,
    card: EtalonCard | null,
    next: EtalonCard | null,
    standard: EtalonSummary | null,
) {
    const preset = initialMachine(next)
    const manualCode = unitid.trim() && unitid !== initialMachine(card).unitid
    return {
        ...preset,
        standard,
        name,
        unitid: manualCode ? unitid : preset.unitid,
        isVertical: name.trim() ? name.includes('(В)') : preset.isVertical,
    }
}

/** Готовит свойства новой машины или только изменения относительно выбранной ревизии. */
export function creationRequest(
    {standard, ...values}: CreateValues,
    card: EtalonCard | null,
    placementId: number,
    afterUnitId: number | null,
) {
    const {name, unitid, isVertical: _vertical, ...properties} = values
    const identity = {name, unitid: storedMachineId(unitid), placement_id: placementId}
    if (!standard)
        return {
            standard: null,
            data: {
                ...identity,
                properties: {
                    ...properties,
                },
            },
        } as const
    const changes = machinePatch({...initialMachine(card), name, unitid}, values)
    if (card?.snapshot.properties.masterShaftNo == null)
        changes.masterShaftNo = values.masterShaftNo
    return {
        standard,
        data: {
            ...identity,
            afterUnitId,
            ...(Object.keys(changes).length ? {properties: changes} : {}),
        },
    } as const
}

/** Список источников включает создание без эталона. */
export function creationOptions(items: EtalonSummary[]) {
    return [
        {value: '', label: 'Без эталона'},
        ...items.map((item) => ({
            value: String(item.etalonId),
            label: item.etalonId + ' — ' + item.name,
        })),
    ]
}
