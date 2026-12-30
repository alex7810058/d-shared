import type {Msg, NatsConnection, SubscriptionOptions} from '@nats-io/nats-core'
import {wsconnect} from '@nats-io/nats-core'
import {afterEach, expect, test, vi} from 'vitest'

import {createNatsClient} from '../../nats/nats-client'
import {createDiezApi} from '../diez-api'

vi.mock('@nats-io/nats-core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@nats-io/nats-core')>()),
    wsconnect: vi.fn<typeof wsconnect>(),
}))

const clients: ReturnType<typeof createDiezApi>[] = []
const settings = {
    subjectPrefix: 'sadko.web',
    application: 'DIAES',
    registrationTimeoutMs: 100,
    requestTimeoutMs: 500,
    heartbeatIntervalMs: 1000,
}

function setup(register = true, response: unknown = {Success: true, Data: {id: 7}}) {
    let callback: SubscriptionOptions['callback']
    const connection = {
        isClosed: () => false,
        close: async () => {},
        flush: async () => {},
        subscribe: vi.fn<
            (subject: string, options: SubscriptionOptions) => {unsubscribe: () => void}
        >((_subject, options) => {
            callback = options.callback
            return {unsubscribe: () => {}}
        }),
        publish: vi.fn<(subject: string, body: string) => void>(() => {
            if (register)
                queueMicrotask(() =>
                    callback?.(null, {
                        json: () => ({iface: 'sys', method: 'setApiServer'}),
                    } as unknown as Msg),
                )
        }),
        request: vi.fn<
            (
                subject: string,
                body: string,
                options: {timeout: number},
            ) => Promise<{json: () => unknown}>
        >(async () => ({json: () => response})),
    }
    vi.mocked(wsconnect).mockResolvedValue(connection as unknown as NatsConnection)
    const transport = createNatsClient({servers: 'ws://test.invalid', timeoutMs: 500})
    const api = createDiezApi(transport, settings)
    clients.push(api)
    return {api, connection}
}

afterEach(() => {
    for (const client of clients.splice(0)) client.close()
    vi.resetAllMocks()
})

test('подключается и регистрируется без прикладного запроса', async () => {
    const {api, connection} = setup()
    await api.connect()
    expect(connection.subscribe).toHaveBeenCalledTimes(1)
    expect(connection.publish).toHaveBeenCalledTimes(1)
    expect(connection.request).not.toHaveBeenCalled()
})

test('передаёт обработчику исходный ответ вместе с данными', async () => {
    const {api} = setup(true, {Success: true, Data: {id: 7}, extra: 'сохранить'})
    const result = await api.request({iface: 'test', method: 'read'}, (data, response) => ({
        data,
        response,
    }))
    expect(result).toEqual({
        data: {id: 7},
        response: {Success: true, Data: {id: 7}, extra: 'сохранить'},
    })
})

test('вход во время стартового подключения использует ту же регистрацию', async () => {
    const {api, connection} = setup()
    await Promise.all([
        api.connect(),
        api.request({iface: 'user', method: 'login', data: {}}, (data) => data),
    ])
    expect(wsconnect).toHaveBeenCalledTimes(1)
    expect(connection.subscribe).toHaveBeenCalledTimes(1)
    expect(connection.request).toHaveBeenCalledTimes(1)
})

test('регистрирует клиент перед прикладным запросом в персональный subject', async () => {
    const {api, connection} = setup()
    const result = await api.request(
        {
            iface: 'test',
            method: 'read',
            data: {id: 7},
        },
        (data) => data,
    )

    expect(result).toEqual({id: 7})
    expect(connection.subscribe).toHaveBeenCalledTimes(1)
    const subject = connection.subscribe.mock.calls[0]?.[0]
    expect(subject).toMatch(/^sadko\.web\.[^.]+\.DIAES$/)
    expect(connection.publish).toHaveBeenCalledWith(
        'sadko.web.connected',
        JSON.stringify({
            guid: subject?.replace('sadko.web.', ''),
        }),
    )
    expect(connection.request).toHaveBeenCalledWith(
        subject,
        JSON.stringify({
            iface: 'test',
            method: 'read',
            data: {id: 7},
        }),
        {timeout: 500},
    )
})

test('не отправляет пользовательский запрос до регистрации API', async () => {
    const {api, connection} = setup(false)
    await expect(api.request({iface: 'test', method: 'read'}, (data) => data)).rejects.toThrow(
        'timeout',
    )
    expect(connection.request).not.toHaveBeenCalled()
})

test('добавляет заданный токен к запросам и позволяет его сбросить', async () => {
    const {api, connection} = setup()
    api.setToken('session-token')
    await api.request({iface: 'test', method: 'read'}, (data) => data)
    expect(connection.request.mock.calls[0]?.[1]).toContain('"token":"session-token"')
    api.setToken(undefined)
    await api.request({iface: 'test', method: 'read'}, (data) => data)
    expect(connection.request.mock.calls[1]?.[1]).not.toContain('token')
})

test('не отправляет запрос, если его контекст сменился во время регистрации', async () => {
    const {api, connection} = setup()
    let isCurrent = true
    api.setToken('old-session')
    const pending = api.request({iface: 'test', method: 'write'}, (data) => data, {
        isCurrent: () => isCurrent,
    })
    isCurrent = false
    api.setToken('new-session')

    await expect(pending).rejects.toThrow('Контекст запроса изменился')
    expect(connection.request).not.toHaveBeenCalled()
})

test('не повторяет запрос после восстановления сессии, если его контекст сменился', async () => {
    const {api, connection} = setup()
    let isCurrent = true
    const recover = async () => {
        isCurrent = false
        api.setToken('refreshed-token', recover)
        return true
    }
    api.setToken('session-token', recover)
    connection.request.mockResolvedValueOnce({
        json: () => ({Success: false, Message: 'Неверный или просроченный токен'}),
    })

    await expect(
        api.request({iface: 'test', method: 'write'}, (data) => data, {
            isCurrent: () => isCurrent,
        }),
    ).rejects.toThrow('Контекст запроса изменился')
    expect(connection.request).toHaveBeenCalledTimes(1)
})

test('ошибка прикладного API становится отклонённым Promise', async () => {
    const {api} = setup(true, {Success: false, Message: 'Запрос отклонён'})
    await expect(api.request({iface: 'test', method: 'read'}, (data) => data)).rejects.toThrow(
        'Запрос отклонён',
    )
})

test('ожидание аппаратного чтения переопределяется только в транспорте, остальные запросы сохраняют общий таймаут', async () => {
    const {api, connection} = setup()
    await api.request({iface: 'hub', method: 'read'}, (data) => data, {timeoutMs: 130000})
    expect(connection.request.mock.calls[0]?.[2]).toEqual({timeout: 130000})
    expect(JSON.parse(connection.request.mock.calls[0]?.[1] ?? '{}')).toEqual({
        iface: 'hub',
        method: 'read',
    })
    await api.request({iface: 'test', method: 'read'}, (data) => data)
    expect(connection.request.mock.calls[1]?.[2]).toEqual({timeout: 500})
})
