import {
    wsconnect,
    type Msg,
    type NatsConnection,
    type SubscriptionOptions,
} from '@nats-io/nats-core'
import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {StrictMode} from 'react'
import {createHashRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiMethods, diezApi, natsClient} from '@/shared/api'
import {saveWorkspacePosition} from '@/shared/lib/workspace-position'

import {AppProviders} from '../providers'
import {routes} from '../router'

vi.mock('@nats-io/nats-core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@nats-io/nats-core')>()),
    wsconnect: vi.fn<typeof wsconnect>(),
}))

const routers: ReturnType<typeof createHashRouter>[] = []

function openLogin(response: unknown, initialHash = '#/') {
    let callback: SubscriptionOptions['callback']
    const request = vi.fn<(subject: string, body: string) => Promise<{json: () => unknown}>>(
        async () => ({json: () => response}),
    )
    vi.mocked(wsconnect).mockResolvedValue({
        isClosed: () => false,
        close: async () => {},
        flush: async () => {},
        request,
        subscribe: (_subject: string, options: SubscriptionOptions) => {
            callback = options.callback
            return {unsubscribe: () => {}}
        },
        publish: () =>
            queueMicrotask(() =>
                callback?.(null, {
                    json: () => ({iface: 'sys', method: 'setApiServer'}),
                } as unknown as Msg),
            ),
    } as unknown as NatsConnection)
    window.location.hash = initialHash
    const router = createHashRouter(routes)
    routers.push(router)
    const view = render(
        <StrictMode>
            <RouterProvider router={router} />
        </StrictMode>,
        {wrapper: AppProviders},
    )
    return {
        request,
        unmount: () => {
            router.dispose()
            view.unmount()
        },
    }
}

afterEach(async () => {
    for (const router of routers.splice(0)) router.dispose()
    toast.dismiss()
    useSessionStore.getState().clearSession()
    diezApi.close()
    await natsClient.close()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    useSessionStore.setState({signedOut: false})
    vi.resetAllMocks()
    window.location.hash = ''
    localStorage.clear()
})

test.each(['/trends?node=unit%3A2', '/catalogs?tab=defects&node=123'])(
    'после входа восстанавливается сохранённый адрес %s',
    async (position) => {
        saveWorkspacePosition(7, position)
        const user = userEvent.setup()
        const login = {
            Success: true,
            Data: {id: 7, login: 'operator', full_name: 'Оператор', token: 'token'},
        }
        const {request} = openLogin(login)
        request.mockImplementation(async (_subject, body) => {
            const {method} = JSON.parse(body)
            return {json: () => (method === apiMethods.getList ? {Success: true, Data: []} : login)}
        })
        await user.type(await screen.findByLabelText('Логин'), 'operator')
        await user.type(screen.getByLabelText('Пароль'), 'test-password')
        await user.click(screen.getByRole('button', {name: 'Войти'}))
        await waitFor(() => expect(window.location.hash).toBe(`#${position}`))
    },
)

test('прямая ссылка при входе важнее сохранённого места и сохраняет параметры страницы', async () => {
    localStorage.setItem('diez.workspace.7', '/trends?node=unit%3A2')
    const user = userEvent.setup()
    openLogin(
        {Success: true, Data: {id: 7, login: 'operator', full_name: 'Оператор', token: 'token'}},
        '#/reports?example=1',
    )
    await user.type(await screen.findByLabelText('Логин'), 'operator')
    await user.type(screen.getByLabelText('Пароль'), 'test-password')
    await user.click(screen.getByRole('button', {name: 'Войти'}))
    await waitFor(() => expect(window.location.hash).toBe('#/reports?example=1'))
})

test('при входе другого пользователя не восстанавливается место предыдущего', async () => {
    localStorage.setItem('diez.workspace.7', '/trends?node=unit%3A2')
    const user = userEvent.setup()
    openLogin({Success: true, Data: {id: 8, login: 'second', full_name: 'Второй', token: 'token'}})
    await user.type(await screen.findByLabelText('Логин'), 'second')
    await user.type(screen.getByLabelText('Пароль'), 'test-password')
    await user.click(screen.getByRole('button', {name: 'Войти'}))
    expect(await screen.findByRole('button', {name: 'Второй'})).toBeVisible()
    expect(window.location.hash).toBe('#/')
})

test('неавторизованный пользователь видит вход; пустая форма не отправляет запрос', async () => {
    const user = userEvent.setup()
    const {request} = openLogin({Success: false})

    await user.click(await screen.findByRole('button', {name: 'Войти'}))
    expect(await screen.findByText('Введите логин')).toBeVisible()
    expect(screen.getByText('Введите пароль')).toBeVisible()
    expect(request).not.toHaveBeenCalled()
    expect(wsconnect).not.toHaveBeenCalled()
    expect(window.location.hash).toBe('#/login')
})

test('успешный user.login открывает приложение, выход возвращает пустую форму', async () => {
    const user = userEvent.setup()
    const {request} = openLogin({
        Success: true,
        Data: {
            id: 7,
            login: 'operator',
            full_name: 'Оператор',
            token: 'session-token',
            password: 'hash',
        },
    })

    await user.type(await screen.findByLabelText('Логин'), 'operator')
    await user.type(screen.getByLabelText('Пароль'), 'test-password')
    await user.click(screen.getByRole('button', {name: 'Войти'}))

    expect(await screen.findByRole('button', {name: 'Оператор'})).toBeVisible()
    expect(window.location.hash).toBe('#/')
    expect(request.mock.calls[0]?.[0]).toMatch(/^sadko\.web\.[^.]+\.DIAES$/)
    expect(JSON.parse(request.mock.calls[0]?.[1] ?? '{}')).toEqual({
        iface: 'user',
        method: 'login',
        data: {login: 'operator', password: 'test-password'},
    })
    expect(useSessionStore.getState().user).toEqual({id: 7, login: 'operator', name: 'Оператор'})
    await user.click(screen.getByRole('button', {name: 'Оператор'}))
    await user.click(screen.getByRole('button', {name: 'Выйти'}))
    expect(await screen.findByLabelText('Пароль')).toHaveValue('')
    expect(useSessionStore.getState().user).toBeNull()
    expect(localStorage.getItem('diez.session')).toBeNull()
})

test.each([
    {Success: false, Message: 'Неверный логин или пароль'},
    {Success: true, Data: null},
])('отказ user.login остаётся на форме и показывает ошибку: %j', async (response) => {
    const user = userEvent.setup()
    openLogin(response)
    await user.type(await screen.findByLabelText('Логин'), 'operator')
    await user.type(screen.getByLabelText('Пароль'), 'wrong-password')
    await user.click(screen.getByRole('button', {name: 'Войти'}))

    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный логин или пароль')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Войти'})).toBeEnabled())
    expect(window.location.hash).toBe('#/login')
    expect(useSessionStore.getState().user).toBeNull()
})

test('dev-режим входит с Root/root без токена и ввода; явный выход оставляет форму', async () => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('MODE', 'development')
    const {request} = openLogin({
        Success: true,
        Data: {id: 7, login: 'Root', full_name: 'Разработчик', token: 'new-token'},
    })
    expect(await screen.findByRole('button', {name: 'Разработчик'})).toBeVisible()
    expect(JSON.parse(request.mock.calls[0]?.[1] ?? '{}')).toMatchObject({
        iface: 'user',
        method: 'login',
        data: {login: 'Root', password: 'root'},
    })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Разработчик'}))
    await user.click(screen.getByRole('button', {name: 'Выйти'}))
    expect(await screen.findByLabelText('Пароль')).toHaveValue('')
    expect(
        request.mock.calls.filter(([, body]) => JSON.parse(body).method === 'login'),
    ).toHaveLength(1)
})

test('ошибка dev-входа оставляет доступный ручной вход без цикла повторов', async () => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('MODE', 'development')
    openLogin({Success: false, Message: 'Неверный логин или пароль'})
    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный логин или пароль')
    expect(screen.getByRole('button', {name: 'Войти'})).toBeEnabled()
})

test('production не выполняет автоматический вход с dev-реквизитами', async () => {
    vi.stubEnv('DEV', false)
    vi.stubEnv('MODE', 'production')
    const {request} = openLogin({Success: false})
    expect(await screen.findByLabelText('Логин')).toHaveValue('')
    expect(request).not.toHaveBeenCalled()
})

test('после перезапуска входит по сохранённому токену и сохраняет новый', async () => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('MODE', 'development')
    const response = {
        Success: true,
        Data: {id: 7, login: 'Root', full_name: 'Разработчик', token: 'session-token'},
    }
    const first = openLogin(response)
    expect(await screen.findByRole('button', {name: 'Разработчик'})).toBeVisible()
    first.unmount()
    useSessionStore.setState({user: null, signedOut: false})
    diezApi.close()
    await natsClient.close()
    const second = openLogin({
        Success: true,
        Data: {...response.Data, token: 'renewed-token'},
    })
    expect(await screen.findByRole('button', {name: 'Разработчик'})).toBeVisible()
    const payload = JSON.parse(second.request.mock.calls[0]?.[1] ?? '{}')
    expect(payload).toEqual({
        iface: 'user',
        method: 'loginWithToken',
        data: {token: 'session-token'},
    })
    expect(localStorage.getItem('diez.session')).toBe('{"userId":7,"token":"renewed-token"}')
})

test('после перезапуска API переходит к форме входа и удаляет отклонённый токен', async () => {
    localStorage.setItem('diez.session', '{"userId":7,"token":"old-token"}')
    const {request} = openLogin({Success: false, Message: 'Invalid or expired token'})

    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    expect(JSON.parse(request.mock.calls[0]?.[1] ?? '{}')).toEqual({
        iface: 'user',
        method: 'loginWithToken',
        data: {token: 'old-token'},
    })
    expect(await screen.findByRole('button', {name: 'Войти'})).toBeEnabled()
    expect(await screen.findByText('Сессия истекла. Войдите снова.')).toBeVisible()
    expect(localStorage.getItem('diez.session')).toBeNull()
})

test('сбой связи при восстановлении входа сохраняет токен для следующей попытки', async () => {
    const saved = '{"userId":7,"token":"old-token"}'
    localStorage.setItem('diez.session', saved)
    const {request} = openLogin({Success: false})
    request.mockRejectedValueOnce(new Error('API недоступен'))

    expect(await screen.findByRole('alert')).toHaveTextContent('API недоступен')
    expect(screen.getByRole('button', {name: 'Войти'})).toBeEnabled()
    expect(localStorage.getItem('diez.session')).toBe(saved)
})

test('при отказе токена в открытом приложении пытается восстановить вход и открывает форму', async () => {
    useSessionStore.getState().setSession({
        user: {id: 7, login: 'operator', name: 'Оператор'},
        token: 'old-token',
    })
    const {request} = openLogin({Success: false, Message: 'Invalid or expired token'})
    request.mockImplementation(async (_subject, body) => {
        const {method} = JSON.parse(body)
        return {
            json: () =>
                method === 'loginWithToken'
                    ? {Success: false, Message: 'Invalid or expired token'}
                    : {Success: false, Message: 'Неверный или просроченный токен'},
        }
    })

    await expect(
        diezApi.request({iface: 'diaes', method: 'getCapabilities'}, (value) => value),
    ).rejects.toThrow('Неверный или просроченный токен')
    expect(await screen.findByRole('button', {name: 'Войти'})).toBeEnabled()
    expect(await screen.findByText('Сессия истекла. Войдите снова.')).toBeVisible()
    expect(
        request.mock.calls.filter(([, body]) => JSON.parse(body).method === 'loginWithToken'),
    ).toHaveLength(1)
    expect(localStorage.getItem('diez.session')).toBeNull()
})

test('параллельные отказы старого токена приводят к одному повторному входу', async () => {
    useSessionStore.getState().setSession({
        user: {id: 7, login: 'operator', name: 'Оператор'},
        token: 'old-token',
    })
    const {request} = openLogin({Success: true, Data: []})
    request.mockImplementation(async (_subject, body) => {
        const {method, token} = JSON.parse(body)
        if (method === 'loginWithToken')
            return {
                json: () => ({
                    Success: true,
                    Data: {id: 7, login: 'operator', full_name: 'Оператор', token: 'renewed-token'},
                }),
            }
        if (method === 'getCapabilities' && token === 'old-token')
            return {json: () => ({Success: false, Message: 'Токен не привязан к текущему клиенту'})}
        return {json: () => ({Success: true, Data: token === 'renewed-token' ? 'resumed' : []})}
    })
    const load = () =>
        diezApi.request({iface: 'diaes', method: 'getCapabilities'}, (value) => value)

    await expect(Promise.all([load(), load()])).resolves.toEqual(['resumed', 'resumed'])
    expect(
        request.mock.calls.filter(([, body]) => JSON.parse(body).method === 'loginWithToken'),
    ).toHaveLength(1)
    expect(localStorage.getItem('diez.session')).toBe('{"userId":7,"token":"renewed-token"}')
})
