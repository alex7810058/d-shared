import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const properties = z.object({
    id: z.int().positive(),
    properties: z.object({reportId: z.int()}),
    reportOptions: z.array(z.object({id: z.int()})),
})

/** Перед формированием протокола проверяет актуальное назначение и наличие шаблона. */
export async function resolveReportId(uid: number) {
    const card = await diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.getProperties, data: {id: uid}},
        (value) => {
            const result = properties.safeParse(value)
            if (!result.success) throw Error('Сервер не вернул настройки шаблона агрегата.')
            return result.data
        },
    )
    if (card.id !== uid) throw Error('Получены настройки отчёта другого агрегата.')
    const available = (id: number) =>
        id > 0 && card.reportOptions.some((option) => option.id === id)
    if (available(card.properties.reportId)) return card.properties.reportId
    if (available(1)) return 1
    throw Error('Шаблон по умолчанию недоступен. Выберите шаблон протокола в свойствах агрегата.')
}
