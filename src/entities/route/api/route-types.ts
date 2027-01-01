import {z} from 'zod'

import {apiIfaces, apiMethods, catalogItemsFilter, diezApi} from '@/shared/api'
import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

const catalogList = z.array(
    z.object({
        id: z.unknown().optional(),
        type: z.unknown().optional(),
        deleted_at: z.unknown().optional(),
    }),
)

/** Читает элементы только активных каталогов маршрутов, сохраняя порядок ответа сервера. */
export async function readRouteTypes<T>(
    parseItems: (catalogIds: ReadonlySet<number>, items: unknown) => T[],
): Promise<T[]> {
    const catalogs = await diezApi.request(
        {iface: apiIfaces.catalog, method: apiMethods.getList},
        (data) => parseSchema(catalogList, data),
    )
    const ids = new Set(
        catalogs
            .filter((row) => row.type === 'route' && !row.deleted_at)
            .map((row) => parseSchema(positiveIdSchema, row.id)),
    )
    if (!ids.size) return []
    return diezApi.request(
        {
            iface: apiIfaces.catalogItem,
            method: apiMethods.getList,
            where: catalogItemsFilter([...ids]),
        },
        (data) => parseItems(ids, data),
    )
}
