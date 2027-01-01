import {format, parseISO} from 'date-fns'

import type {RepairDates} from '@/entities/block-repairs'

/** Показывает время записи в часовом поясе оператора. */
export function stamp(value: string) {
    return format(parseISO(value), 'dd.MM.yyyy, HH:mm')
}
/** Форматирует календарную дату ремонта без сдвига часового пояса. */
export function day(value: string | null) {
    return value ? format(parseISO(value), 'dd.MM.yyyy') : 'не задана'
}

/** Вычисляет будущую границу прогноза и выявляет перенос ремонта на более раннюю дату. */
export function previewRepair(source: RepairDates, selected: string[], date: string) {
    const ids = new Set(selected)
    let latest: string | null = null
    let earlier = false
    for (const {blockId, repairDate} of source.blocks) {
        const next = ids.has(blockId) ? date : repairDate
        if (next && (!latest || next > latest)) latest = next
        if (ids.has(blockId) && repairDate && date < repairDate) earlier = true
    }
    return {latest, earlier}
}
