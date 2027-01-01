import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {receiveStdFile} from './std-file-reception'

const capabilitySchema = z.object({
    automaticUnpackSupported: z.boolean(),
    fileReceptionSupported: z.boolean(),
})

/** Уточняет доступность приёма файла и автоматического режима без USB-запроса. */
export function getStd510ReceptionCapabilities() {
    return diezApi.request(
        {iface: apiIfaces.hub, method: apiMethods.getStd510ReceptionCapabilities, data: {}},
        (value) => parseSchema(capabilitySchema, value),
    )
}

/** Загружает измерения из файла СТД-510 для просмотра и ручной распаковки. */
export function receiveStd510File(file: File, isCurrent: () => boolean) {
    return receiveStdFile('STD510', file, isCurrent)
}
