import type {QueryClient} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

import type {MeasureRoute} from '../model/types'

/** Свежий ответ получен, но сохранённый маршрут отличается от ожидаемого. */
export class RouteCopyVerificationMismatch extends Error {
    readonly route: MeasureRoute | undefined

    constructor(route: MeasureRoute | undefined) {
        super(
            route
                ? 'В базе другой состав. Замена маршрута не подтверждена.'
                : 'Маршрут больше недоступен. Замена маршрута не подтверждена.',
        )
        this.route = route
    }
}

/** Принимает прочитанное состояние без повторной записи и сбрасывает зависимые списки. */
export async function acceptCopyVerificationMismatch(
    client: QueryClient,
    base: MeasureRoute,
    mismatch: RouteCopyVerificationMismatch,
    isCurrent: () => boolean,
) {
    const key = queryKeys.routesEditor.list(base.uid, false)
    await client.cancelQueries({queryKey: key, exact: true})
    if (!isCurrent()) return
    const saved = mismatch.route
    client.setQueryData<MeasureRoute[]>(key, (routes) =>
        routes?.flatMap((route) => (route.id !== base.id ? [route] : saved ? [saved] : [])),
    )
    void client.invalidateQueries({queryKey: key, exact: true})
    void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(base.uid)})
    void client.invalidateQueries({queryKey: queryKeys.routesEditor.list(base.uid, true)})
}
