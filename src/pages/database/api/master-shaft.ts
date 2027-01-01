import type {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {masterShaftSelectionSchema as selection} from '../model/aggregate-properties'
import type {AggregateDraft} from './aggregate-draft-api'
import {AggregateReloadRequiredError} from './save-errors'

type Shafts = AggregateDraft['shafts']

function physical(shafts: Shafts) {
    return shafts.filter((shaft) => shaft.id !== '__fp__')
}

/** Первое добавление определяем по всему агрегату, независимо от блока и начала нумерации. */
export function firstDraftMaster(before: Shafts, after: Shafts) {
    if (physical(before).length) return undefined
    const first = physical(after)[0]
    return first ? Number(first.number) : undefined
}

/** Отличает частичную запись от отказа сохранения самого состава. */
export class MasterShaftSaveError extends AggregateReloadRequiredError {}

function sameShafts(left: Shafts, right: Shafts) {
    return (
        left.length === right.length &&
        left.every((shaft) =>
            right.some((row) => row.id === shaft.id && Number(row.number) === Number(shaft.number)),
        )
    )
}

function checkTarget(result: z.infer<typeof selection>, target: Shafts[number] | undefined) {
    const options = result.availableMasterShafts
    if (!target) {
        if (options.length) throw Error('Список валов изменился')
        return
    }
    const matches = options.filter((row) => row.number === Number(target.number))
    if (matches.length !== 1 || matches[0]?.id !== target.id)
        throw Error('Номер задающего вала не подтверждён')
}

/** После записи состава сверяет выбор по ID вала и сохраняет только изменившийся номер. */
export async function syncMasterShaft(
    id: number,
    before: Shafts,
    after: Shafts,
    persisted: Shafts = before,
    isCurrent: () => boolean = () => true,
) {
    const previous = physical(before)
    const next = physical(after)
    const first = firstDraftMaster(before, after)
    if (
        first === undefined &&
        previous.every((old) =>
            next.some((row) => row.id === old.id && String(row.number) === String(old.number)),
        )
    )
        return

    const read = () =>
        diezApi.request(
            {iface: apiIfaces.unit, method: apiMethods.getProperties, data: {id}},
            (value) => selection.parse(value),
        )
    try {
        const current = await read()
        if (current.id !== id) throw Error('Неверный агрегат')
        const saved = current.properties.masterShaftNo
        // При повторе номер уже может относиться к новому составу.
        const applied = first !== undefined || sameShafts(physical(persisted), next)
        const existing = applied ? next.find((row) => Number(row.number) === saved) : undefined
        const selected = previous.find((row) => Number(row.number) === saved)
        if (!existing && first === undefined && !selected && next.length) return
        const target = existing ?? next.find((row) => row.id === selected?.id) ?? next[0]
        const masterShaftNo = target ? Number(target.number) : null
        checkTarget(current, target)
        if (saved === masterShaftNo) return
        if (!isCurrent()) throw Error('Сессия завершена.')
        await diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.updateProperties,
                data: {id, properties: {masterShaftNo}},
            },
            (value) => {
                const result = selection.parse(value)
                checkTarget(result, target)
                if (result.id !== id || result.properties.masterShaftNo !== masterShaftNo)
                    throw Error('Не подтверждён выбор задающего вала')
            },
            {isCurrent},
        )
        const confirmed = await read()
        checkTarget(confirmed, target)
        if (confirmed.id !== id || confirmed.properties.masterShaftNo !== masterShaftNo)
            throw Error('После записи номер задающего вала отличается')
    } catch (cause) {
        throw new MasterShaftSaveError(
            'Состав агрегата записан. Не удалось подтвердить задающий вал. Перечитайте данные и проверьте свойства агрегата.',
            {cause},
        )
    }
}
