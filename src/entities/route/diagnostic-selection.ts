function key(uid: number) {
    return `diez:diagnostic-route:${uid}`
}

/** Запоминает выбранный диагностический маршрут для агрегата. */
export function saveDiagnosticRoute(uid: number, routeId: number) {
    try {
        localStorage.setItem(key(uid), String(routeId))
    } catch {
        // Недоступное хранилище не мешает работе редактора маршрутов.
    }
}

/** Возвращает ранее выбранный маршрут или null, если выбор недоступен. */
export function getDiagnosticRoute(uid: number): number | null {
    try {
        const raw = localStorage.getItem(key(uid))
        if (!raw || !/^[1-9]\d*$/.test(raw)) return null
        const id = Number(raw)
        return Number.isSafeInteger(id) ? id : null
    } catch {
        return null
    }
}
