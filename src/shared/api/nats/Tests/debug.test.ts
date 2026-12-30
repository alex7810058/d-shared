import {afterEach, expect, test, vi} from 'vitest'

import {logApiMessage, logNatsMessage} from '../debug'

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
})

test('при выключенном флаге не пишет в консоль', () => {
    vi.stubEnv('PROD', true)
    vi.stubEnv('NATS_PUBLIC_DEBUG', 'false')
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    logNatsMessage('Запрос →', 'test.read', {id: 1})
    expect(log).not.toHaveBeenCalled()
})

test.each([undefined, 'true'])(
    'рабочая сборка не печатает запросы даже при NATS_PUBLIC_DEBUG=%s',
    (flag) => {
        vi.stubEnv('PROD', true)
        vi.stubEnv('NATS_PUBLIC_DEBUG', flag)
        vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {})
        vi.spyOn(console, 'groupEnd').mockImplementation(() => {})
        const log = vi.spyOn(console, 'log').mockImplementation(() => {})
        logNatsMessage('Запрос →', 'test.read', {id: 1, token: 'private-token'})
        expect(log).not.toHaveBeenCalled()
    },
)

test('показывает JSON, скрывая вложенные секреты и их повторы в сообщениях', () => {
    vi.stubEnv('NATS_PUBLIC_DEBUG', 'true')
    vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {})
    vi.spyOn(console, 'groupEnd').mockImplementation(() => {})
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    logNatsMessage('Ответ ←', 'test.read', {
        token: 'private-token',
        nested: [{password: 'private-password'}],
        Message: 'private-password private-token',
        id: 1,
    })
    const output = JSON.stringify(log.mock.calls)
    expect(output).not.toContain('private-password')
    expect(output).not.toContain('private-token')
    expect(output).toContain('[скрыто]')
    expect(output).toContain('"id":1')
})

test('показывает iface и метод запроса в цветном заголовке ответа', () => {
    vi.stubEnv('NATS_PUBLIC_DEBUG', 'true')
    const group = vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {})
    vi.spyOn(console, 'groupEnd').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    logNatsMessage('Ответ ←', 'test.read', {Data: []}, 12, {iface: 'routes', method: 'get'})
    expect(group).toHaveBeenCalledWith(
        expect.stringContaining('routes.get'),
        expect.stringContaining('color:'),
        expect.any(String),
        expect.stringContaining('color:'),
        expect.any(String),
    )
})

test.each([
    {token: 'secret'},
    {type: 'token'},
    {type: 'token', payload: null},
    {iface: 'hub', method: 'getDevices', data: {}, token: 'secret'},
])('не выводит служебное сообщение с токеном без тела %j', (data) => {
    vi.stubEnv('NATS_PUBLIC_DEBUG', 'true')
    const group = vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {})
    vi.spyOn(console, 'groupEnd').mockImplementation(() => {})
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    logApiMessage('test.read', data)
    logNatsMessage('Ответ ←', 'test.read', data)
    expect(group).not.toHaveBeenCalled()
    expect(log).not.toHaveBeenCalled()
})

test.each(['Сообщение ←', 'Регистрация API →', 'Ошибка API', 'connected'])(
    'не выводит событие %s',
    (event) => {
        vi.stubEnv('NATS_PUBLIC_DEBUG', 'true')
        const group = vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {})
        logNatsMessage(event, 'test.read', {iface: 'user', method: 'login'})
        expect(group).not.toHaveBeenCalled()
    },
)

test.each([
    {iface: 'unitPicture', method: 'getList', where: 'uid = 8', token: 'secret'},
    {iface: 'diagnosis_run', method: 'getList', limit: 10, offset: 0, token: 'secret'},
    {iface: 'unitPicture', method: 'getList'},
    {iface: 'hub', method: 'getDiagnosticUnitAcousticSamples', data: {uid: 8}, token: 'secret'},
])('не дублирует запрос в логе входящих сообщений %j', (request) => {
    vi.stubEnv('NATS_PUBLIC_DEBUG', 'true')
    const group = vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {})
    const end = vi.spyOn(console, 'groupEnd').mockImplementation(() => {})
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    logApiMessage('test.read', request)

    expect(group).not.toHaveBeenCalled()
    expect(log).not.toHaveBeenCalled()
    expect(end).not.toHaveBeenCalled()

    logNatsMessage('Запрос →', 'test.read', request)
    expect(group).toHaveBeenCalledOnce()
    expect(log).toHaveBeenCalledOnce()
})

test('различает цветом запрос и ответ', () => {
    vi.stubEnv('NATS_PUBLIC_DEBUG', 'true')
    const group = vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {})
    vi.spyOn(console, 'groupEnd').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    logNatsMessage('Запрос →', 'test.read', {iface: 'hub', method: 'get'})
    logNatsMessage('Ответ ←', 'test.read', {Data: []}, 1, {iface: 'hub', method: 'get'})
    expect(group.mock.calls[0]?.[1]).not.toBe(group.mock.calls[1]?.[1])
    expect(group.mock.calls[0]?.[3]).toBe(group.mock.calls[1]?.[3])
    expect(group.mock.calls[0]?.[0]).toContain('%cЗапрос →%c')
    expect(group.mock.calls[1]?.[0]).toContain('%cОтвет ←%c')
})
