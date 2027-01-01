import {createUuid} from '@/shared/lib/uuid'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {itemBlock, type DraftCollection, type DraftItem} from './utils'

/** Добавляет элемент в черновик, не обращаясь к API. */
export function appendItem(
    unit: AggregateDraft,
    collection: DraftCollection,
    block: string,
    reservedShafts: DraftItem[] = [],
    options: {shaft?: boolean; fulcrum?: boolean} = {},
): AggregateDraft {
    let target = unit.blocks.find((item) => item.id === block)
    if (target && collection === 'shafts') {
        const updates: Record<string, string> = {}
        const calculate = (
            field: 'first_shaft' | 'first_fulcrum',
            rows: DraftItem[],
            count: number,
        ) => {
            const start = Number(target?.[field])
            if (!Number.isSafeInteger(start) || start < 1) return
            const used = new Set(rows.map((row) => Number(row.number)).filter(Number.isSafeInteger))
            let next = start
            while (
                Array.from({length: count}, (_, offset) => next + offset).some((number) =>
                    used.has(number),
                )
            )
                next++
            if (next !== start) updates[field] = String(next)
        }
        if (options.shaft && !unit.shafts.some((row) => row.block === block && row.id !== '__fp__'))
            calculate('first_shaft', unit.shafts, 1)
        if (options.fulcrum && !unit.fulcrums.some((row) => itemBlock(unit, row) === block))
            calculate('first_fulcrum', unit.fulcrums, 2)
        if (Object.keys(updates).length) {
            unit = {
                ...unit,
                blocks: unit.blocks.map((row) => (row.id === block ? {...row, ...updates} : row)),
            }
            target = unit.blocks.find((row) => row.id === block)
        }
    }
    const id = createUuid()
    let item: DraftItem
    if (collection === 'blocks') {
        const blockNumber =
            Math.max(
                unit.blocks.length,
                ...unit.blocks.map((b) => Number(b.blockNumber ?? b.number) || 0),
            ) + 1
        const next = (field: 'first_shaft' | 'first_fulcrum', items: DraftItem[]) =>
            String(
                Math.max(
                    0,
                    ...unit.blocks.map((b) => Number(b[field]) || 0),
                    ...items.map((row) => Number(row.number) || 0),
                ) + 1,
            )
        item = {
            id: `bk_${id}`,
            blockNumber,
            name: `Блок ${blockNumber}`,
            type: 1,
            btwRepair: 9000,
            maxSpeed: 7.1,
            first_shaft: next('first_shaft', unit.shafts),
            first_fulcrum: next('first_fulcrum', unit.fulcrums),
            placement: {functional: '', cinematic: ''},
        }
    } else {
        if (!target) throw Error('Выберите блок')
        if (collection === 'shafts') {
            const items = unit.shafts.filter((row) => row.block === block && row.id !== '__fp__')
            const first = Number(target.first_shaft)
            const numbers = items.map((row) => Number(row.number))
            const validFirst = Number.isSafeInteger(first) && first > 0 ? first : 1
            const last = numbers.at(-1)
            const number =
                Number.isSafeInteger(last) && last! >= 0 && last! < Number.MAX_SAFE_INTEGER
                    ? last! + 1
                    : validFirst
            const ids = [...unit.shafts, ...reservedShafts]
                .map((row) => /^sh(\d+)$/.exec(row.id))
                .map((match) => Number(match?.[1]) || 0)
            const next = Math.max(0, ...ids) + 1
            item = {
                id: `sh${next}`,
                block,
                name: `Вал ${number}`,
                number: String(number),
                drivingShaft: null,
                index: String(number - validFirst + 1),
                is_leading: items.length === 0,
                placement: {functional: '', cinematic: ''},
                calculationMode: 'without_supports',
            }
        } else if (collection === 'transmissions') {
            item = {
                id: `tr-${id}`,
                name: 'ЗП N=0/0',
                block,
                type: 'gear',
                ratio: '',
                transmissionRatio: 'by_teeth',
                drivingElement: '0',
                drivenElement: '0',
                master: '',
                slave: '',
                isNew: false,
                number:
                    Math.max(0, ...unit.transmissions.map((row) => Number(row.number) || 0)) + 1,
            }
        } else {
            const number =
                (Number(target.first_fulcrum) || 1) +
                unit.fulcrums.filter((f) => itemBlock(unit, f) === block).length
            item = {
                id: `fulcrum-${id}`,
                number: String(number),
                name: `Опора ${number}`,
                block,
                shaft: '',
                axialSensitivity: 0,
                verticalSensitivity: 0,
                horizontalSensitivity: 0,
            }
        }
    }
    const next = {...unit, [collection]: [...unit[collection], item]}
    if (collection === 'shafts') {
        const first = Math.max(
            Number(target?.first_fulcrum) || 1,
            ...unit.fulcrums
                .filter((f) => itemBlock(unit, f) === block)
                .map((f) => (Number(f.number) || 0) + 1),
        )
        return {
            ...next,
            fulcrums: [
                ...unit.fulcrums,
                ...[0, 1].map((offset) => ({
                    id: `fulcrum-${createUuid()}`,
                    block,
                    shaft: item.id,
                    number: String(first + offset),
                    name: `Опора ${first + offset}`,
                    verticalSensitivity: '0',
                    horizontalSensitivity: '0',
                    axialSensitivity: '0',
                })),
            ],
        }
    }
    return next
}
