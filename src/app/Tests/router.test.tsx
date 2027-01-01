import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createHashRouter, RouterProvider} from 'react-router'
import {afterEach, expect, test} from 'vitest'

import {AppProviders} from '../providers'
import {routes} from '../router'

const routers: ReturnType<typeof createHashRouter>[] = []

afterEach(() => {
    for (const router of routers.splice(0)) router.dispose()
    window.location.hash = ''
})

test('открывает стартовую страницу через hash-маршрут Electron', async () => {
    window.location.hash = '#/'
    const router = createHashRouter(routes)
    routers.push(router)
    render(<RouterProvider router={router} />, {wrapper: AppProviders})

    expect(await screen.findByRole('heading', {name: 'ДИЭС (DIAES)', level: 1})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Войти'})).toBeVisible()
})

test('возвращает пользователя с неизвестного маршрута на стартовую страницу', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/unknown'
    const router = createHashRouter(routes)
    routers.push(router)
    render(<RouterProvider router={router} />, {wrapper: AppProviders})

    expect(await screen.findByRole('heading', {name: 'Страница не найдена'})).toBeVisible()
    await user.click(screen.getByRole('link', {name: 'На главную'}))
    expect(await screen.findByRole('heading', {name: 'ДИЭС (DIAES)', level: 1})).toBeVisible()
    expect(window.location.hash).toBe('#/login')
})
