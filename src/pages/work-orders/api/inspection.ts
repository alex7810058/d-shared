import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {listPdf} from './list-pdf'

export type Period = {placementId: number; from: string; to: string; timeZone: string}
const order = z.object({
    placementId: z.int().positive(),
    from: z.iso.date(),
    to: z.iso.date(),
    revision: z.string().min(1),
    missing: z.int().nonnegative(),
    items: z.array(
        z.object({
            uid: z.int().positive(),
            house: z.string(),
            name: z.string(),
            last: z.iso.date().nullable(),
            due: z.iso.date(),
            point: z.string().nullable(),
            targets: z.array(z.string()),
        }),
    ),
})

/** Загружает только сроки в выбранном интервале по месту установки. */
export function getInspectionOrder(period: Period) {
    return diezApi.request(
        {iface: apiIfaces.report, method: apiMethods.getInspectionOrder, data: period},
        (value) => {
            const result = order.parse(value)
            if (
                result.placementId !== period.placementId ||
                result.from !== period.from ||
                result.to !== period.to
            )
                throw Error('Получен список за другой период или для другого места')
            return result
        },
    )
}

/** Печатает проверенный список обследования. */
export function inspectionPdf(period: Period, revision: string, signal: AbortSignal) {
    return listPdf(apiMethods.prepareInspectionOrder, period, revision, signal)
}
