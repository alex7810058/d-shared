import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {listPdf} from './list-pdf'

const repairList = z.object({
    placementId: z.int().positive(),
    location: z.string(),
    revision: z.string().min(1),
    incomplete: z.boolean(),
    items: z.array(
        z.object({
            houseId: z.int().positive(),
            house: z.string(),
            uid: z.int().positive(),
            runId: z.int().positive().optional(),
            name: z.string(),
            date: z.iso.datetime({offset: true}),
            reason: z.enum(['Превышение вибрации', 'Сильный дефект']),
        }),
    ),
})

/** Загружает все цеха выбранного места в порядке печати. */
export function getRepairList(placementId: number, signal: AbortSignal) {
    return diezApi.request(
        {iface: apiIfaces.report, method: apiMethods.getRepairList, data: {placementId}},
        (value) => {
            const result = repairList.parse(value)
            if (result.placementId !== placementId) throw Error('Получены данные другого места')
            return result
        },
        {isCurrent: () => !signal.aborted},
    )
}

/** Передаёт только место и версию списка. Состав повторно проверяет сервер. */
export function repairListPdf(placementId: number, revision: string, signal: AbortSignal) {
    return listPdf(apiMethods.prepareRepairList, {placementId}, revision, signal)
}

export type RepairListData = z.infer<typeof repairList>
export type RepairTarget = Pick<RepairListData['items'][number], 'uid' | 'runId' | 'date'>
