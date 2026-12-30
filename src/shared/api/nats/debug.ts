import {apiIfaces} from '@/shared/api/api-ifaces'
import {config} from '@/shared/config'
import {paths, workspaceSections} from '@/shared/config/routes'

const sensitiveKey = /pass|token|authorization|secret|credential|authenticator/i

/** Возвращает название страницы без параметров URL, которые могут содержать секреты. */
export function getNatsRequestOrigin() {
    if (typeof window === 'undefined') return 'Приложение'
    const path = window.location.hash.slice(1).split(/[?#]/)[0] || window.location.pathname
    return path === paths.login
        ? 'Вход'
        : (workspaceSections.find((section) => section.path === path)?.title ?? 'Приложение')
}

function isEmptyTokenMessage(data: unknown) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false
    const message = data as Record<string, unknown>
    if (message.type === 'error' || message.Success === false) return false
    if (message.type !== 'token' && !('token' in message)) return false
    return Object.entries(message).every(
        ([key, value]) =>
            ['token', 'type', 'iface', 'method', 'context'].includes(key) ||
            value == null ||
            (['data', 'Data', 'payload'].includes(key) &&
                typeof value === 'object' &&
                !Array.isArray(value) &&
                Object.keys(value).length === 0),
    )
}

/** Выводит снимок сообщения NATS без паролей и токенов при включённой диагностике. */
export function logNatsMessage(
    event: string,
    subject: string,
    data: unknown,
    elapsedMs?: number,
    context?: unknown,
    output: {
        source?: 'NATS API' | 'NATS transport' | 'Device'
        level?: 'log' | 'warn' | 'error'
        origin?: string
    } = {},
) {
    if (!config.nats.debug || (event !== 'Запрос →' && event !== 'Ответ ←')) return
    if (event === 'Ответ ←' && isEmptyTokenMessage(data)) return
    const secrets = new Set<string>()
    const visited = new WeakSet<object>()
    function collect(value: unknown, depth = 0) {
        if (!value || typeof value !== 'object' || depth > 15 || visited.has(value)) return
        visited.add(value)
        for (const [key, item] of Object.entries(value)) {
            if (sensitiveKey.test(key) && typeof item === 'string' && item) secrets.add(item)
            collect(item, depth + 1)
        }
    }
    collect(data)
    collect(context)
    function redact(value: unknown, depth = 0): unknown {
        if (depth > 15) return '[обрезано]'
        if (typeof value === 'string') {
            for (const secret of [...secrets].sort((a, b) => b.length - a.length)) {
                value = (value as string).split(secret).join('[скрыто]')
            }
            return value
        }
        if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1))
        if (value && typeof value === 'object') {
            return Object.fromEntries(
                Object.entries(value).map(([key, item]) => {
                    if (sensitiveKey.test(key)) return [key, '[скрыто]']
                    if ((key === 'shafts' || key === 'transmissions') && typeof item === 'string') {
                        try {
                            const parsed: unknown = JSON.parse(item)
                            if (Array.isArray(parsed)) return [key, redact(parsed, depth + 1)]
                        } catch {
                            // Некорректные данные остаются строкой для диагностики.
                        }
                    }
                    return [key, redact(item, depth + 1)]
                }),
            )
        }
        return value
    }
    const request = context ?? data
    const iface =
        request && typeof request === 'object' && 'iface' in request ? request.iface : undefined
    const method =
        request && typeof request === 'object' && 'method' in request ? request.method : undefined
    const eventColor = event === 'Запрос →' ? '#4da3ff' : event === 'Ответ ←' ? '#55c98b' : null
    const title = `[${output.source ?? 'NATS API'}] ${eventColor ? `%c${event}%c` : event}`
    const eventStyles = eventColor ? [`color: ${eventColor}; font-weight: bold`, ''] : []
    const suffix = ` · ${subject}${elapsedMs === undefined ? '' : ` · ${Math.round(elapsedMs)} мс`}`
    if (typeof iface === 'string') {
        const hue = iface
            .split('')
            .reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 360, 0)
        console.groupCollapsed(
            `${title} · %c${String(redact(iface))}${typeof method === 'string' ? `.${String(redact(method))}` : ''}%c · ${output.origin ?? getNatsRequestOrigin()}${suffix}`,
            ...eventStyles,
            `color: hsl(${hue}, 65%, 45%); font-weight: bold`,
            '',
        )
    } else {
        console.groupCollapsed(`${title}${suffix}`, ...eventStyles)
    }
    console[output.level ?? 'log'](redact(data))
    console.groupEnd()
}

/** Пропускает эхо запросов и отделяет ошибки устройств от остальных сообщений API. */
export function logApiMessage(subject: string, data: unknown) {
    if (data && typeof data === 'object' && 'iface' in data && 'method' in data) {
        // Подписка на персональный subject получает также исходящие запросы к 1С.
        const hasResponse = ['type', 'Success', 'Data', 'payload', 'Message', 'Error'].some(
            (key) => key in data,
        )
        if (!hasResponse && (data.iface === apiIfaces.hub || !('data' in data))) return
    }
    const isError = Boolean(
        data && typeof data === 'object' && 'type' in data && data.type === 'error',
    )
    const isDevice = Boolean(
        data && typeof data === 'object' && 'context' in data && data.context === 'device',
    )
    const payload = data && typeof data === 'object' && 'payload' in data ? data.payload : undefined
    const critical = Boolean(
        payload &&
        typeof payload === 'object' &&
        'is_critical' in payload &&
        payload.is_critical === true,
    )
    logNatsMessage(
        isError ? (isDevice ? 'Ошибка устройства' : 'Ошибка API') : 'Сообщение ←',
        subject,
        data,
        undefined,
        undefined,
        {
            source: isDevice ? 'Device' : 'NATS API',
            level: isError ? (isDevice && !critical ? 'warn' : 'error') : 'log',
        },
    )
}
