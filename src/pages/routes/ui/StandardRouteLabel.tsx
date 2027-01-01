import {LoaderCircle} from 'lucide-react'

/** Показывает формирование стандартного маршрута на кнопке запуска. */
export function StandardRouteLabel({busy}: {busy: boolean}) {
    if (!busy) return 'Стандартный маршрут'
    return (
        <>
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            Формирование маршрута…
        </>
    )
}
