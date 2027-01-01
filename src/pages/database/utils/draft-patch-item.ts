import {patchBlock} from '@/entities/aggregate'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {patchFulcrumNumber} from './renumber-fulcrums'
import {
    itemBlock,
    referenceValue,
    textValue,
    transmissionRatio,
    type DraftCollection,
    type DraftItem,
} from './utils'

/** Если прежний вал удалён, при отмене остальных полей опора сохраняет текущее назначение. */
export function restoreFulcrumCard(unit: AggregateDraft, item: DraftItem, snapshot: DraftItem) {
    const shaft = referenceValue(snapshot.shaft)
    return shaft && !unit.shafts.some((row) => row.id === shaft)
        ? {...snapshot, shaft: item.shaft, block: item.block}
        : snapshot
}

/** Отменяет правки параметров передачи, сохраняя актуальные назначения из карточек валов. */
export function restoreTransmissionCard(item: DraftItem, snapshot: DraftItem) {
    const restored = {...snapshot}
    for (const key of ['master', 'slave', 'masterShaftId', 'slaveShaftId']) {
        if (Object.hasOwn(item, key)) restored[key] = item[key]
        else delete restored[key]
    }
    return restored
}

/** Меняет поле элемента и сразу обновляет обратную связь передачи в общем черновике. */
export function patchItem(
    unit: AggregateDraft,
    collection: DraftCollection,
    id: string,
    key: string,
    value: unknown,
    previousFirst?: number,
): AggregateDraft {
    if (collection === 'blocks' && key === 'first_fulcrum')
        return patchFulcrumNumber(unit, id, value, true, previousFirst)
    if (collection === 'fulcrums' && key === 'number')
        return patchFulcrumNumber(unit, id, value, false)
    if (
        collection === 'transmissions' &&
        ['type', 'transmissionRatio', 'ratio', 'drivingElement', 'drivenElement'].includes(key)
    ) {
        return {
            ...unit,
            transmissions: unit.transmissions.map((item) => {
                if (item.id !== id) return item
                const updated = {...item, [key]: value}
                const type = textValue(updated.type)
                if (type === 'sleeve') updated.transmissionRatio = 'by_teeth'
                const mode = referenceValue(updated.transmissionRatio)
                const driving = textValue(updated.drivingElement),
                    driven = textValue(updated.drivenElement)
                updated.ratio = transmissionRatio(updated)
                const prefix = type === 'gear' ? 'ЗП' : 'РП'
                updated.name =
                    type === 'sleeve'
                        ? `Мф N=${driving || textValue(updated.number) || '?'}`
                        : mode === 'direct'
                          ? `${prefix} R=${textValue(updated.ratio) || '?'}`
                          : `${prefix} N=${driving || '?'}/${driven || '?'}`
                return updated
            }),
        }
    }
    const next = {
        ...unit,
        [collection]: unit[collection].map((item) => {
            if (item.id !== id) return item
            if (collection === 'blocks') return patchBlock(item, key, value)
            // У старой опоры блок может определяться только через вал до снятия связи.
            if (collection === 'fulcrums' && key === 'shaft' && !referenceValue(value))
                return {...item, block: itemBlock(unit, item), shaft: value}
            return {...item, [key]: value}
        }),
    }
    if (collection === 'blocks' && key === 'first_shaft') {
        const first = Number(value)
        const shafts = unit.shafts.filter((shaft) => shaft.id !== '__fp__' && shaft.block === id)
        if (
            Number.isSafeInteger(first) &&
            first > 0 &&
            Number.isSafeInteger(first + shafts.length - 1)
        ) {
            let number = first
            next.shafts = unit.shafts.map((shaft) => {
                if (shaft.id === '__fp__' || shaft.block !== id) return shaft
                const nextNumber = String(number++)
                const name =
                    shaft.name === `Вал ${textValue(shaft.number)}`
                        ? `Вал ${nextNumber}`
                        : shaft.name
                return {...shaft, number: nextNumber, name}
            })
        }
    }
    if (collection !== 'shafts' || !['drivingShaft', 'transmission'].includes(key)) return next
    const old = unit.shafts.find((s) => s.id === id)
    const shaft = next.shafts.find((s) => s.id === id)
    if (!shaft) return next
    const previous = referenceValue(old?.transmission) || referenceValue(old?.transmissionId)
    if (key === 'drivingShaft' && !value && previous && referenceValue(old?.drivingShaft)) {
        shaft.transmission = null
        if (Object.hasOwn(shaft, 'transmissionId')) shaft.transmissionId = null
    }
    const driving = referenceValue(shaft.drivingShaft),
        transmission = referenceValue(shaft.transmission)
    // У ранее сохранённой пары API может вернуть те же связи под именами диагностики.
    const alias = key === 'drivingShaft' ? 'masterShaftId' : 'transmissionId'
    if (Object.hasOwn(shaft, alias)) shaft[alias] = referenceValue(value) || null
    return {
        ...next,
        transmissions: unit.transmissions.map((item) => {
            let result = item
            const slave = referenceValue(item.slave) || referenceValue(item.slaveShaftId)
            if (item.id === previous && slave === id) result = {...item, master: '', slave: ''}
            if (item.id === transmission && driving && (!slave || slave === id))
                result = {...result, master: driving, slave: id}
            if (result !== item) {
                if (Object.hasOwn(item, 'masterShaftId'))
                    result.masterShaftId = result.master || null
                if (Object.hasOwn(item, 'slaveShaftId')) result.slaveShaftId = result.slave || null
            }
            return result
        }),
    }
}
