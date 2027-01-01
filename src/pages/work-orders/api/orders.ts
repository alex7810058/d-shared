import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const work = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    diagnosisStateId: z.int().optional(),
    diagnosisArchiveOrder: z.int().nullable().optional(),
})
export type Work = z.infer<typeof work>

/** У ручной строки нет привязки. Оба поля нужны, чтобы сервер отличал её от старого формата. */
export function orderSnapshot(items: Work[]) {
    return items.map((item) =>
        item.diagnosisStateId === undefined
            ? {...item, diagnosisStateId: null, diagnosisArchiveOrder: null}
            : item,
    )
}

/** Все операции проверяют идентификаторы до обновления кэша. */
export function orderApi(uid: number, runId: number) {
    const result = z.object({uid: z.literal(uid), runId: z.literal(runId), items: z.array(work)})
    function request(
        method:
            | typeof apiMethods.getDiagnosisRepairJobs
            | typeof apiMethods.updateDiagnosisRepairJobs
            | typeof apiMethods.previewDiagnosisRepairJobs,
        data: Record<string, unknown> = {},
        isCurrent?: () => boolean,
    ) {
        return diezApi.request(
            {iface: apiIfaces.diaes, method, data: {uid, runId, ...data}},
            (v) => result.parse(v).items,
            {isCurrent},
        )
    }
    return {
        read: () => request(apiMethods.getDiagnosisRepairJobs),
        save: (items: Work[], expected: Work[], isCurrent: () => boolean) =>
            request(
                apiMethods.updateDiagnosisRepairJobs,
                {items: orderSnapshot(items), expected: orderSnapshot(expected)},
                isCurrent,
            ),
        preview: (minPrb: number, minStrength: number) =>
            request(apiMethods.previewDiagnosisRepairJobs, {minPrb, minStrength}),
    }
}
