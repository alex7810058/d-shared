import {isCatalogTab, paths, workspaceSections} from '@/shared/config/routes'

/** Проверяет адрес раздела и сохраняет вкладку справочника и выбор дерева. */
export function normalizeWorkspacePosition(value: string): string | null {
    try {
        const url = new URL(value, 'https://workspace.invalid')
        if (
            url.origin !== 'https://workspace.invalid' ||
            !workspaceSections.some((s) => s.path === url.pathname)
        )
            return null
        const params = new URLSearchParams()
        const tab = url.searchParams.get('tab')
        if (url.pathname === paths.catalogs && isCatalogTab(tab)) params.set('tab', tab)
        for (const key of ['tree', 'node', 'referenceNode']) {
            const entry = url.searchParams.get(key)
            if (entry && entry.length <= 200 && (key !== 'tree' || entry === 'standards'))
                params.set(key, entry)
        }
        const query = params.toString()
        return url.pathname + (query ? '?' + query : '')
    } catch {
        return null
    }
}

/** Читает сохранённый раздел пользователя из локального профиля приложения. */
export function readWorkspacePosition(userId: number): string | null {
    try {
        const value = localStorage.getItem(`diez.workspace.${userId}`)
        return value ? normalizeWorkspacePosition(value) : null
    } catch {
        return null
    }
}

/** Сохраняет раздел и выбор дерева без пользовательских данных и токена. */
export function saveWorkspacePosition(userId: number, value: string): void {
    try {
        const position = normalizeWorkspacePosition(value)
        if (position) localStorage.setItem(`diez.workspace.${userId}`, position)
    } catch {
        // Недоступное хранилище не должно блокировать работу приложения.
    }
}

/** Выбирает целевой раздел после входа с приоритетом явного адреса. */
export function resolveWorkspacePosition(
    userId: number,
    requested: unknown,
): {to: string; restored: boolean} {
    if (typeof requested === 'string') {
        const direct = normalizeWorkspacePosition(requested)
        if (direct && (direct !== paths.home || requested !== paths.home))
            return {to: requested, restored: false}
    }
    const saved = readWorkspacePosition(userId)
    return {to: saved ?? paths.home, restored: saved !== null}
}
