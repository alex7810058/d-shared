import {parseRepairs, repairEdits, type RepairDates} from '@/entities/block-repairs'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

export {getBlockRepairs, type RepairDates} from '@/entities/block-repairs'

/** Сохраняет даты из прогнозов вместе с исходными значениями для проверки конфликта. */
export function setBlockRepairs(source: RepairDates, dates: ReadonlyMap<string, string | null>) {
    const {uid} = source
    const blocks = repairEdits(source, dates)
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.setBlockRepairDates,
            data: {uid, blocks, utcOffsetMinutes: -new Date().getTimezoneOffset()},
        },
        (value) => parseRepairs(uid, value),
    )
}
