import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

// Границы полей действуют при редактировании, в стартовом INI могут быть иные значения.
const profileSchema = z.object({
    minPrb: z.number(),
    maxStrength: z.number(),
    maxDepth: z.int(),
    maxInterval: z.int(),
})

/** Читает стартовый профиль Hub для формы, не обращаясь к конкретному агрегату. */
export function getPrognosisSettings() {
    return diezApi.request(
        {iface: apiIfaces.diaes, method: apiMethods.getPrognosisSettings, data: {}},
        (value) => parseSchema(profileSchema, value, 'Не удалось прочитать параметры прогноза'),
    )
}
