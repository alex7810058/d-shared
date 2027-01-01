import type {AggregateDraft} from '../api/aggregate-draft-api'
import {itemBlock, textValue} from './utils'

/** Восстанавливает номера опор из служебной записи и, при пропусках, по блокам как во Vue. */
export function restoreFulcrumNumbers(unit: AggregateDraft): AggregateDraft {
    const raw = unit.shafts.find((shaft) => shaft.id === '__fp__')?._fulcrum_placements
    const entries =
        raw && typeof raw === 'object' && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : {}
    const fulcrums = unit.fulcrums.map((item) => {
        const entry = entries[item.id]
        if (item.number !== undefined && item.number !== null && item.number !== '') return item
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return item
        const number = (entry as Record<string, unknown>).number
        return number === undefined ? item : {...item, number}
    })
    if (
        !fulcrums.some(
            (item) => item.id !== '__fp__' && !Number.isFinite(parseInt(textValue(item.number))),
        )
    )
        return {...unit, fulcrums}
    const numbers = new Map<string, number>()
    const used = new Set(
        fulcrums
            .map((item) => Number(textValue(item.number)))
            .filter((value) => Number.isSafeInteger(value) && value > 0),
    )
    const lastNumbers = new Map<string, number>()
    const blocks = unit.blocks.map((block, index) => {
        const items = fulcrums.filter(
            (item) => item.id !== '__fp__' && itemBlock(unit, item) === block.id,
        )
        if (!items.length) return block
        const parsed = parseInt(textValue(block.first_fulcrum))
        const previousBlock = unit.blocks[index - 1]
        const prior = previousBlock ? lastNumbers.get(previousBlock.id) : undefined
        const first =
            prior === undefined
                ? Number.isFinite(parsed)
                    ? parsed
                    : 1
                : Math.max(prior + 1, Number.isFinite(parsed) ? parsed : prior + 1)
        items.forEach((item, i) => {
            if (Number.isFinite(parseInt(textValue(item.number)))) return
            let candidate = first + i
            while (used.has(candidate)) candidate++
            used.add(candidate)
            numbers.set(item.id, candidate)
        })
        lastNumbers.set(block.id, first + items.length - 1)
        return Number.isFinite(parsed) ? block : {...block, first_fulcrum: String(first)}
    })
    return {
        ...unit,
        blocks,
        fulcrums: fulcrums.map((item) => {
            const number = numbers.get(item.id)
            if (number === undefined) return item
            return {
                ...item,
                number: String(number),
                name: /^Опора\s*\d*$/.test(textValue(item.name).trim()) ? '' : item.name,
            }
        }),
    }
}
