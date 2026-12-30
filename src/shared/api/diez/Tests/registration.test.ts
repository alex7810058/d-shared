import type {Msg, NatsConnection, SubscriptionOptions} from '@nats-io/nats-core'
import {afterEach, expect, test, vi} from 'vitest'

import * as logs from '../../nats/debug'
import {registerApiConnection} from '../registration'

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

test('скрывает повторные служебные логи, сохраняя heartbeat, первое подтверждение и ошибки', async () => {
    vi.stubGlobal('crypto', {getRandomValues: crypto.getRandomValues.bind(crypto)})
    vi.useFakeTimers()
    const incoming = vi.spyOn(logs, 'logApiMessage').mockImplementation(() => {})
    const outgoing = vi.spyOn(logs, 'logNatsMessage').mockImplementation(() => {})
    let callback: SubscriptionOptions['callback']
    const confirmation = {iface: 'sys', method: 'setApiServer'}
    const emit = (data: unknown) => {
        void callback?.(null, {json: () => data} as unknown as Msg)
    }
    const publish = vi.fn<() => void>(() => emit(confirmation))
    const nc = {
        isClosed: () => false,
        flush: async () => {},
        subscribe: (_subject: string, options: SubscriptionOptions) => {
            callback = options.callback
            return {unsubscribe: () => {}}
        },
        publish,
    } as unknown as NatsConnection
    const registration = registerApiConnection(nc, {
        subjectPrefix: 'sadko.web',
        application: 'DIAES',
        registrationTimeoutMs: 100,
        requestTimeoutMs: 500,
        heartbeatIntervalMs: 1000,
    })
    try {
        await registration.ready
        expect(registration.subject).toMatch(
            /^sadko\.web\.[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.DIAES$/,
        )
        await vi.advanceTimersByTimeAsync(3000)
        expect(publish).toHaveBeenCalledTimes(4)
        expect(incoming).toHaveBeenCalledTimes(1)
        expect(outgoing).toHaveBeenCalledTimes(1)
        const error = {...confirmation, type: 'error', payload: {message: 'Ошибка API'}}
        emit(error)
        expect(incoming).toHaveBeenLastCalledWith(registration.subject, error)
        expect(incoming).toHaveBeenCalledTimes(2)
    } finally {
        registration.close()
    }
})
