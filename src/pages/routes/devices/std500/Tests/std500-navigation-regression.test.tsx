import {act, fireEvent, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'

import {
    openStd500,
    persistEditorRoute,
    requests,
    respondToSave,
    respondWith,
    savedEditorRoute,
    setStoredRoutes,
} from '../../../Tests/editor-flow-fixture'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'

test('возврат через другое определение восстанавливает сохранённую функцию', async () => {
    const user = userEvent.setup()
    setStoredRoutes([savedEditorRoute, {...savedEditorRoute, id: 9}])
    const router = await openStd500('/routes?node=unit%3A12&route=8&function=81')
    respondWith((route) => ({
        ...route,
        items: [...route.items, ...serverPreviewResponse(route, [7]).measureRoute.items],
    }))
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    await user.clear(screen.getByRole('spinbutton', {name: 'Номер опоры'}))
    await user.type(screen.getByRole('spinbutton', {name: 'Номер опоры'}), '7')
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    const support = await screen.findByRole('button', {name: 'Опора 7'})
    await user.click(
        within(support.closest('[data-slot="collapsible"]')!).getByRole('button', {
            name: 'Раскрыть Горизонтальное',
        }),
    )
    await user.click(screen.getByRole('button', {name: /· №-1$/}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('-1'),
    )
    await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
    await user.click(screen.getByRole('option', {name: /№9$/}))
    const save = await screen.findByRole('button', {name: 'Сохранить и перейти'})
    await act(async () => {
        fireEvent.click(save)
    })
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('9'),
    )
    await screen.findByText('Выберите функцию')
    await act(() => router.navigate('/data-import?node=unit%3A12'))
    await act(() => router.navigate(-1))
    await screen.findByText('Выберите функцию')
    await act(() => router.navigate(-1))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8'),
    )
    expect(
        requests.filter((request) => request.method === apiMethods.std500RouteSaveRequest),
    ).toHaveLength(1)
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('205'),
    )
}, 15000)

test('возврат к другой функции во время записи сохраняет подтверждённый переход', async () => {
    const user = userEvent.setup()
    const router = await openStd500('/routes?node=unit%3A12&route=8&function=81')
    await act(() => router.navigate('/routes?node=unit%3A12&route=8&function=85'))
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    let release!: () => void
    respondToSave(
        (route) =>
            new Promise((resolve) => {
                release = () => resolve(persistEditorRoute(route))
            }),
    )
    await act(() => router.navigate('/database?node=unit%3A12'))
    await user.click(await screen.findByRole('button', {name: 'Сохранить и перейти'}))
    await waitFor(() =>
        expect(
            requests.filter((request) => request.method === apiMethods.std500RouteSaveRequest),
        ).toHaveLength(1),
    )
    await act(() => router.navigate(-1))
    expect(new URLSearchParams(router.state.location.search).get('function')).toBe('81')
    expect([...router.state.blockers.values()][0]?.state ?? 'unblocked').toBe('unblocked')
    await act(async () => release())
    await waitFor(() => expect(router.state.location.pathname).toBe('/database'))
})

test('запоздалое чтение после смены сессии не заполняет общий кэш', async () => {
    const user = userEvent.setup()
    const router = await openStd500('/routes?node=unit%3A12&route=8&function=85')
    const mock = vi.spyOn(diezApi, 'request')
    const previous = mock.getMockImplementation()!
    let release: (() => void) | undefined
    mock.mockImplementation(async (request, parse) => {
        const result = await previous(request, parse)
        if (
            request.method === apiMethods.getMeasureRoutes &&
            requests.some((request) => request.method === apiMethods.std500RouteSaveRequest)
        ) {
            await new Promise<void>((resolve) => {
                release = resolve
            })
        }
        return result
    })
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    await act(() => router.navigate('/database?node=unit%3A12'))
    await user.click(await screen.findByRole('button', {name: 'Сохранить и перейти'}))
    await waitFor(() => expect(release).toBeDefined())
    await act(async () => useSessionStore.getState().expireSession())
    expect(queryClient.getQueryData(queryKeys.routesEditor.list(12, false))).toBeUndefined()
    await act(async () => {
        useSessionStore
            .getState()
            .setSession({user: {id: 2, login: 'another', name: 'Другой'}, token: 'another'})
    })
    await act(async () => release!())
    expect(queryClient.getQueryData(queryKeys.routesEditor.list(12, false))).toBeUndefined()
})

test('последующее сохранение не подменяет новую функцию с тем же временным ID', async () => {
    const user = userEvent.setup()
    const router = await openStd500()
    async function addAndSelect(number: string) {
        respondWith((route) => ({
            ...route,
            items: [
                ...route.items,
                ...serverPreviewResponse(route, [Number(number)]).measureRoute.items,
            ],
        }))
        await user.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
        await user.clear(screen.getByRole('spinbutton', {name: 'Номер опоры'}))
        await user.type(screen.getByRole('spinbutton', {name: 'Номер опоры'}), number)
        await user.click(screen.getByRole('button', {name: 'Добавить'}))
        const support = await screen.findByRole('button', {name: 'Опора ' + number})
        await user.click(
            within(support.closest('[data-slot="collapsible"]')!).getByRole('button', {
                name: 'Раскрыть Горизонтальное',
            }),
        )
        await user.click(screen.getByRole('button', {name: /· №-1$/}))
    }
    await addAndSelect('7')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('205'),
    )
    await addAndSelect('8')
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('-1'),
    )
    expect(screen.getByText('Опора 8 / Горизонтальное / Функция измерения')).toBeVisible()
}, 15000)

test('прямая ссылка раскрывает выбранную функцию после возврата из конфигурации', async () => {
    const user = userEvent.setup()
    const router = await openStd500()
    await user.click(screen.getByRole('button', {name: 'Раскрыть Вертикальное'}))
    await user.click(screen.getByRole('button', {name: /· №83$/}))
    await user.click(screen.getByRole('button', {name: 'Свернуть Горизонтальное'}))
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    await act(() => router.navigate('/routes?node=unit%3A12&route=8&function=81'))
    expect(await screen.findByRole('button', {name: /· №81$/})).toHaveAttribute(
        'aria-current',
        'true',
    )
})

test('серверное ограничение вида не предлагает повторить проверку', async () => {
    const router = await openStd500()
    setStoredRoutes([savedEditorRoute, {...savedEditorRoute, id: 9, routeTypeId: 18}])
    await act(() => queryClient.refetchQueries({queryKey: queryKeys.routesEditor.list(12, false)}))
    await act(() => router.navigate('/routes?node=unit%3A12&route=9'))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(
        screen.queryByRole('button', {name: 'Повторить проверку возможностей'}),
    ).not.toBeInTheDocument()
})
