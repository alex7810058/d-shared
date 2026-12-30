import {z} from 'zod'

import {apiIfaces} from './api-ifaces'
import {apiMethods} from './api-methods'
import {diezApi} from './diez/diez-api'

/** Получает общий список агрегатов для дерева и редакторов. */
export async function getUnitList(): Promise<unknown[]> {
    return readUnits()
}

/** Загружает только проверяемый агрегат, включая разметку схем. */
export async function getUnitRows(id: number) {
    if (!Number.isSafeInteger(id) || id <= 0) throw Error('Некорректный ID агрегата')
    return readUnits('id = ' + id)
}

function readUnits(where?: string) {
    return diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.getList, sort: 'id', ...(where && {where})},
        (data) => {
            const parsed = z
                .union([
                    z.array(z.unknown()),
                    z.object({rows: z.array(z.unknown())}),
                    z.object({data: z.array(z.unknown())}),
                ])
                .parse(data)
            return Array.isArray(parsed) ? parsed : 'rows' in parsed ? parsed.rows : parsed.data
        },
    )
}
