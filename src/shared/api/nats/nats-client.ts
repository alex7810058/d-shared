import {wsconnect, type NatsConnection} from '@nats-io/nats-core'

import {config} from '@/shared/config'

import {getNatsAuth} from './auth'
import {monitorNatsConnection} from './connection-debug'
import {getNatsRequestOrigin, logNatsMessage} from './debug'
import type {NatsClientOptions, NatsRequest} from './model/types'

/** Контекст операции изменился до отправки запроса. */
export class RequestContextChangedError extends Error {
    constructor() {
        super('Контекст запроса изменился')
    }
}

/** Создаёт ленивое WebSocket-соединение и клиент JSON request/reply. Доступы хранятся в памяти. */
export function createNatsClient(options: NatsClientOptions) {
    let connection: Promise<NatsConnection> | undefined

    async function connect(): Promise<NatsConnection> {
        if (connection) {
            const pending = connection
            const current = await pending
            if (!current.isClosed()) return current
            if (connection === pending) connection = undefined
            return connect()
        }

        const pending = (async () => {
            const auth = options.getAuth ? await options.getAuth() : options.auth
            return wsconnect({
                ...auth,
                servers: options.getServers ? await options.getServers() : options.servers,
                timeout: options.timeoutMs,
                waitOnFirstConnect: false,
            })
        })()
        connection = pending
        try {
            const nc = await pending
            void monitorNatsConnection(nc)
            return nc
        } catch (error) {
            if (connection === pending) connection = undefined
            logNatsMessage(
                'Ошибка подключения',
                'соединение',
                {
                    errorType: error instanceof Error ? error.name : 'UnknownError',
                },
                undefined,
                undefined,
                {source: 'NATS transport', level: 'error'},
            )
            throw error
        }
    }

    return {
        getConnection: connect,
        async close() {
            const pending = connection
            try {
                const nc = await pending
                await nc?.close()
            } finally {
                if (connection === pending) connection = undefined
            }
        },
        async request<T>({
            subject,
            payload,
            parse,
            origin = getNatsRequestOrigin(),
            timeoutMs = options.timeoutMs,
            isCurrent,
        }: NatsRequest<T>): Promise<T> {
            if (!subject || /[\s*>]/.test(subject) || subject.split('.').some((part) => !part)) {
                throw new Error('Недопустимый NATS subject для запроса')
            }
            const body = JSON.stringify(payload)
            if (body === undefined) throw new Error('Запрос должен содержать JSON')
            const started = performance.now()
            try {
                const nc = await connect()
                if (isCurrent?.() === false) throw new RequestContextChangedError()
                logNatsMessage('Запрос →', subject, payload, undefined, undefined, {origin})
                const response = await nc.request(subject, body, {timeout: timeoutMs})
                const data = response.json<unknown>()
                logNatsMessage('Ответ ←', subject, data, performance.now() - started, payload, {
                    origin,
                })
                return parse(data)
            } catch (error) {
                logNatsMessage(
                    'Ошибка запроса',
                    subject,
                    {
                        type: error instanceof Error ? error.name : 'UnknownError',
                    },
                    performance.now() - started,
                    payload,
                    {origin, level: 'error'},
                )
                throw error
            }
        },
    }
}

const defaultServers = window.desktop ? undefined : config.nats.servers

export const natsClient = createNatsClient({
    timeoutMs: config.nats.timeoutMs,
    getAuth: getNatsAuth,
    getServers: async () => {
        if (!window.desktop && defaultServers) return defaultServers
        if (!window.desktop) throw new Error('Не задан адрес NATS WebSocket')
        const value = await window.desktop.getNatsServer()
        if (typeof value !== 'string' || !value) throw new Error('Не задан адрес NATS WebSocket')
        const url = new URL(value)
        if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password)
            throw new Error('Некорректный адрес NATS WebSocket')
        return url.href
    },
})
