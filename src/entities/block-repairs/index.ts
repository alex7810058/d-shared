import type {QueryClient} from '@tanstack/react-query'
import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

const date = z.iso.date().nullable()
const repairs = z.object({
    uid: z.number().int().positive(),
    firstDiagnosisDate: date,
    lastRepairDate: date,
    blocks: z.array(
        z.object({blockId: z.string().min(1), blockName: z.string(), repairDate: date}),
    ),
})
export type RepairDates = z.infer<typeof repairs>

/** Проверяет принадлежность ответа агрегату и уникальность блоков. */
export function parseRepairs(uid: number, value: unknown) {
    const result = repairs.parse(value)
    const ids = new Set(result.blocks.map((b) => b.blockId))
    if (result.uid !== uid || ids.size !== result.blocks.length)
        throw new Error('Не удалось определить блоки агрегата')
    return result
}

/** Загружает даты ремонта и первый активный диагноз в календаре оператора. */
export function getBlockRepairs(uid: number) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getBlockRepairDates,
            data: {uid, utcOffsetMinutes: -new Date().getTimezoneOffset()},
        },
        (value) => parseRepairs(uid, value),
    )
}

/** Передаёт исходные даты для проверки параллельных изменений всех блоков. */
export function repairEdits(source: RepairDates, dates: ReadonlyMap<string, string | null>) {
    return source.blocks.map(({blockId, repairDate}) => ({
        blockId,
        expectedRepairDate: repairDate,
        repairDate: dates.get(blockId) ?? repairDate,
    }))
}

/** При переходе между вкладками запоздалое чтение не должно затереть сохранённые даты. */
export async function publishRepairDates(client: QueryClient, dates: RepairDates) {
    const queryKey = queryKeys.forecasts.blockRepairs(dates.uid)
    await client.cancelQueries({queryKey})
    client.setQueryData(queryKey, dates)
}
