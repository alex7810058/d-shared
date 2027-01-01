import {z} from 'zod'

import {initialReportId, readApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const assignment = z.object({
    id: z.int(),
    properties: z.object({reportId: z.int()}),
    reportOptions: z.array(z.object({id: z.int()})).optional(),
})

/** Читает назначение перед выпуском протокола, в том числе после правки в рабочей базе. */
export async function getAssignedReportId(uid: number) {
    const {defaultReportId = initialReportId} = readApplicationSettings(
        useSessionStore.getState().user?.id,
    )
    const result = await diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.getProperties, data: {id: uid}},
        (value) => assignment.parse(value),
    )
    if (result.id !== uid) throw new Error('Свойства относятся к другому агрегату')
    const assigned = result.properties.reportId
    const id = assigned > 0 ? assigned : defaultReportId
    if (result.reportOptions && !result.reportOptions.some((option) => option.id === id)) {
        throw new Error(
            assigned > 0
                ? 'Назначенный шаблон отчёта недоступен'
                : 'Шаблон по умолчанию недоступен. Выберите другой в разделе «Отчёты».',
        )
    }
    return id
}
