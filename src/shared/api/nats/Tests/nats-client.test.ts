import {AuthorizationError, wsconnect, type NatsConnection} from '@nats-io/nats-core'
import {afterEach, expect, test, vi} from 'vitest'

import {createNatsClient} from '../nats-client'

vi.mock('@nats-io/nats-core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@nats-io/nats-core')>()),
    wsconnect: vi.fn<typeof wsconnect>(),
}))

const options = {servers: 'ws://test.invalid:4223', timeoutMs: 500}

function makeConnection() {
    let closed = false
    return {
        async *status() {},
        isClosed: () => closed,
        close: async () => {
            closed = true
        },
        request: vi.fn<() => Promise<{json: () => unknown}>>(async () => ({
            json: () => ({id: 'order-1'}),
        })),
    }
}

afterEach(() => vi.resetAllMocks())

test('параллельные подключения используют одно соединение', async () => {
    const connection = makeConnection()
    vi.mocked(wsconnect).mockResolvedValue(connection as unknown as NatsConnection)
    const client = createNatsClient(options)

    expect(await Promise.all([client.getConnection(), client.getConnection()])).toEqual([
        connection,
        connection,
    ])
    expect(wsconnect).toHaveBeenCalledTimes(1)
    expect(wsconnect).toHaveBeenCalledWith(
        expect.objectContaining({
            servers: 'ws://test.invalid:4223',
            timeout: 500,
        }),
    )
})

test('ошибка авторизации не блокирует следующую попытку подключения', async () => {
    const connection = makeConnection()
    vi.mocked(wsconnect)
        .mockRejectedValueOnce(new AuthorizationError('Authorization Violation'))
        .mockResolvedValueOnce(connection as unknown as NatsConnection)
    const client = createNatsClient(options)

    await expect(client.getConnection()).rejects.toBeInstanceOf(AuthorizationError)
    await expect(client.getConnection()).resolves.toBe(connection)
})

test('получает runtime-доступы перед подключением и объединяет параллельные вызовы', async () => {
    const connection = makeConnection()
    vi.mocked(wsconnect).mockResolvedValue(connection as unknown as NatsConnection)
    const getAuth = vi.fn<() => Promise<{user: string; pass: string}>>(async () => ({
        user: 'test-user',
        pass: 'test-pass',
    }))
    const client = createNatsClient({...options, getAuth})

    await Promise.all([client.getConnection(), client.getConnection()])

    expect(getAuth).toHaveBeenCalledTimes(1)
    expect(wsconnect).toHaveBeenCalledTimes(1)
    expect(wsconnect).toHaveBeenCalledWith(
        expect.objectContaining({
            user: 'test-user',
            pass: 'test-pass',
        }),
    )
})

test('ошибка получения доступов не приводит к анонимному подключению', async () => {
    const client = createNatsClient({
        ...options,
        getAuth: async () => {
            throw new Error('Не удалось получить доступы')
        },
    })

    await expect(client.getConnection()).rejects.toThrow('Не удалось получить доступы')
    expect(wsconnect).not.toHaveBeenCalled()
})

test('после закрытия клиент открывает новое соединение', async () => {
    const first = makeConnection()
    const second = makeConnection()
    vi.mocked(wsconnect)
        .mockResolvedValueOnce(first as unknown as NatsConnection)
        .mockResolvedValueOnce(second as unknown as NatsConnection)
    const client = createNatsClient(options)
    await client.getConnection()
    await client.close()
    await expect(client.getConnection()).resolves.toBe(second)
    expect(first.isClosed()).toBe(true)
    expect(wsconnect).toHaveBeenCalledTimes(2)
})

test('request/reply сериализует JSON и проверяет ответ перед возвратом данных', async () => {
    const connection = makeConnection()
    vi.mocked(wsconnect).mockResolvedValue(connection as unknown as NatsConnection)
    const client = createNatsClient(options)

    const result = await client.request({
        subject: 'orders.get',
        payload: {id: 'order-1'},
        parse: (data: unknown) => {
            if (
                !data ||
                typeof data !== 'object' ||
                !('id' in data) ||
                typeof data.id !== 'string'
            ) {
                throw new Error('Некорректный ответ')
            }
            return data.id
        },
    })

    expect(result).toBe('order-1')
    expect(connection.request).toHaveBeenCalledWith('orders.get', '{"id":"order-1"}', {
        timeout: 500,
    })
    await expect(
        client.request({
            subject: 'orders.get',
            payload: {},
            parse: () => {
                throw new Error('Некорректный ответ')
            },
        }),
    ).rejects.toThrow('Некорректный ответ')
})

test('передаёт таймаут request/reply вызывающему коду', async () => {
    const connection = makeConnection()
    connection.request.mockRejectedValueOnce(new Error('request timed out'))
    vi.mocked(wsconnect).mockResolvedValue(connection as unknown as NatsConnection)
    const client = createNatsClient(options)

    await expect(
        client.request({
            subject: 'orders.get',
            payload: {},
            parse: (data: unknown) => data,
        }),
    ).rejects.toThrow('request timed out')
})

test.each(['', 'orders.*', 'orders.>', 'orders..get', 'orders get'])(
    'не отправляет запрос с недопустимым subject %j',
    async (subject) => {
        const client = createNatsClient(options)
        await expect(
            client.request({subject, payload: {}, parse: (data: unknown) => data}),
        ).rejects.toThrow('subject')
        expect(wsconnect).not.toHaveBeenCalled()
    },
)

test('сохраняет страницу отправки при переходе до получения ответа', async () => {
    vi.stubEnv('NATS_PUBLIC_DEBUG', 'true')
    const group = vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {})
    vi.spyOn(console, 'groupEnd').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const previousHash = window.location.hash
    const connection = makeConnection()
    connection.request.mockImplementation(async () => {
        window.location.hash = '#/routes'
        return {json: () => ({Data: []})}
    })
    vi.mocked(wsconnect).mockResolvedValue(connection as unknown as NatsConnection)
    try {
        window.location.hash = '#/data-import?token=hidden'
        await createNatsClient(options).request({
            subject: 'test.read',
            payload: {iface: 'device', method: 'get'},
            parse: (data: unknown) => data,
        })
        const titles = group.mock.calls
            .map(([title]) => title as string)
            .filter((title) => title.startsWith('[NATS API]'))
        expect(titles).toHaveLength(2)
        for (const title of titles) {
            expect(title).toContain('Приём данных')
            expect(title).toContain('device.get')
            expect(title).not.toContain('hidden')
            expect(title).not.toContain('Маршруты')
        }
    } finally {
        window.location.hash = previousHash
        vi.restoreAllMocks()
        vi.unstubAllEnvs()
    }
})

test('использует runtime-адрес при подключении', async () => {
    const connection = makeConnection()
    vi.mocked(wsconnect).mockResolvedValue(connection as unknown as NatsConnection)
    const client = createNatsClient({...options, getServers: async () => 'wss://runtime.invalid/'})
    await client.getConnection()
    expect(wsconnect).toHaveBeenCalledWith(
        expect.objectContaining({servers: 'wss://runtime.invalid/'}),
    )
})
