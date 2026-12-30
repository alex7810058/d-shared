import type {NatsConnection} from '@nats-io/nats-core'

import {config} from '@/shared/config'

import {logNatsMessage} from './debug'

/** Наблюдает реальные события SDK, не выводя внутренние объекты соединения и доступы. */
export async function monitorNatsConnection(connection: Pick<NatsConnection, 'status'>) {
    if (!config.nats.debug) return
    logNatsMessage('connected', 'соединение', {}, undefined, undefined, {source: 'NATS transport'})
    try {
        for await (const status of connection.status()) {
            if (status.type === 'ping' || status.type === 'update') continue
            logNatsMessage(
                status.type,
                'соединение',
                {
                    type: status.type,
                    ...('error' in status ? {errorType: status.error.name} : {}),
                },
                undefined,
                undefined,
                {
                    source: 'NATS transport',
                    level:
                        status.type === 'error'
                            ? 'error'
                            : status.type === 'disconnect' || status.type === 'staleConnection'
                              ? 'warn'
                              : 'log',
                },
            )
        }
    } catch (error) {
        logNatsMessage(
            'Ошибка наблюдения',
            'соединение',
            {
                errorType: error instanceof Error ? error.name : 'UnknownError',
            },
            undefined,
            undefined,
            {source: 'NATS transport', level: 'error'},
        )
    }
}
