import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createRef, useImperativeHandle, useState} from 'react'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {loadAggregateScheme, schemeImagesApi} from '@/entities/aggregate'
import {useSessionStore} from '@/entities/session'
import {AggregateEditorActivityProvider} from '@/pages/database'
import {apiMethods, diezApi, queryKeys} from '@/shared/api'
import {useSchemeSelection} from '@/shared/lib/scheme-selection'
import {DiagnosisScheme, type SchemeLeave} from '@/widgets/home-diagnoses'

import {HomeSchemeActions} from './HomeSchemeActions'

const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    routers.splice(0).forEach((router) => router.dispose())
    vi.restoreAllMocks()
    useSessionStore.setState({sessionId: null})
    useSchemeSelection.setState({kind: null})
})

async function setup(nextDiagnosis = false) {
    const uid = 12
    const row = {
        id: uid,
        deleted_at: null,
        name: 'Агрегат',
        blocks: [{id: 'b', name: 'Блок', first_shaft: '1', first_fulcrum: '1'}],
        shafts: [
            {
                id: 's',
                name: 'Вал',
                block: 'b',
                number: 1,
                placement: {functional: '(75,10)(120,50)'},
            },
            {
                id: '__fp__',
                _texts: [{id: 'txt', text: 'Вход', placement: {functional: '(20,80)(80,110)'}}],
            },
        ],
        transmissions: [],
        fulcrums: [{id: 'f', shaft: 's', number: 1, placement: {functional: '(10,10)(50,50)'}}],
    }
    const images = {functional: 'one.png', cinematic: 'two.png'}
    const loadImages = vi.spyOn(schemeImagesApi, 'load').mockResolvedValue(images)
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getList) return parse([row])
        throw Error('Неожиданный запрос')
    })
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    client.setQueryData(queryKeys.home.aggregateScheme(uid), {
        ...(await loadAggregateScheme(uid, [row], images)),
        configurationRows: [row],
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(34, 15, 400, 180),
    )
    const beforeLeave: SchemeLeave = {current: null}
    const loadDetails = createRef<() => void>()
    function Scheme() {
        const [loaded, setLoaded] = useState(false)
        useImperativeHandle(loadDetails, () => () => setLoaded(true), [])
        return (
            <DiagnosisScheme
                uid={uid}
                diagnosisKey={nextDiagnosis && loaded ? 'новый' : 'текущий'}
                blocks={[]}
                spinFrequencies={loaded ? {1: 42} : undefined}
                parameters={
                    loaded
                        ? [
                              {
                                  name: 'ДП из полной записи',
                                  fulcrumNumber: 1,
                                  low: null,
                                  high: null,
                                  value: 12,
                              },
                          ]
                        : []
                }
            />
        )
    }
    const router = createMemoryRouter(
        [
            {
                path: '/',
                element: (
                    <HomeSchemeActions uid={uid} beforeLeave={beforeLeave}>
                        <Scheme />
                    </HomeSchemeActions>
                ),
            },
        ],
        {initialEntries: ['/?node=13', '/?node=12']},
    )
    routers.push(router)
    render(
        <QueryClientProvider client={client}>
            <AggregateEditorActivityProvider>
                <RouterProvider router={router} />
            </AggregateEditorActivityProvider>
        </QueryClientProvider>,
    )
    const img = await screen.findByAltText('Функциональная схема')
    Object.defineProperties(img, {naturalWidth: {value: 400}, naturalHeight: {value: 180}})
    fireEvent.load(img)
    const user = userEvent.setup()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Выноска опоры 1'}))
    await user.click(await screen.findByRole('menuitemcheckbox', {name: 'Выноска'}))
    expect(beforeLeave.current).toBeTypeOf('function')
    const failRefresh = async () => {
        await client.invalidateQueries({
            queryKey: queryKeys.equipment.schemeImages(uid),
            refetchType: 'none',
        })
        loadImages.mockRejectedValueOnce(Error('Схема недоступна'))
        await act(() => client.invalidateQueries({queryKey: queryKeys.home.aggregateScheme(uid)}))
        await screen.findByText('Не удалось загрузить схему агрегата')
    }
    return {user, router, beforeLeave, failRefresh, loadDetails: () => loadDetails.current?.()}
}

test('при ошибке обновления схемы остаются правки свойств и выбор при выходе', async () => {
    const {user, router, failRefresh} = await setup()
    await user.dblClick(screen.getByRole('button', {name: /Вал/}))
    const field = await screen.findByLabelText('Название вала s')
    fireEvent.change(field, {target: {value: 'Ротор'}})
    await failRefresh()
    expect(screen.getByLabelText('Название вала s')).toHaveValue('Ротор')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByRole('button', {name: /Вал/})).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Блок'})).not.toBeInTheDocument()
    await act(() => router.navigate(-1))
    const dialog = await screen.findByRole('dialog', {name: 'Схема агрегата'})
    await user.click(within(dialog).getByRole('button', {name: 'Нет'}))
    await waitFor(() => expect(router.state.location.search).toBe('?node=13'))
})

test('после сбоя чтения из открытой карточки нельзя открыть параметры по старому номеру опоры', async () => {
    const notice = vi.spyOn(toast, 'error').mockReturnValue('test')
    const {user, failRefresh} = await setup()
    await user.dblClick(screen.getByRole('button', {name: 'Опора 1'}))
    await screen.findByLabelText('Fo, Гц')
    await failRefresh()
    await user.click(screen.getByRole('button', {name: 'Параметры…'}))
    expect(screen.queryByText('Диагностические параметры')).not.toBeInTheDocument()
    expect(notice).toHaveBeenCalledWith('Не удалось проверить номер опоры. Обновите схему.')
})

test('после сбоя чтения остаётся введённый текст, меню возвращаются при успешном повторе', async () => {
    const {user, failRefresh} = await setup()
    await user.dblClick(screen.getByRole('button', {name: 'Вход'}))
    const input = await screen.findByLabelText('Текст')
    fireEvent.change(input, {target: {value: 'Выход'}})
    await failRefresh()
    expect(screen.getByLabelText('Текст')).toHaveValue('Выход')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByRole('button', {name: 'Вход'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Повторить'}))
    expect(await screen.findByRole('button', {name: 'Вход'})).toBeVisible()
})

test('поиск в дереве не теряет черновик, переход на другой агрегат можно отменить', async () => {
    const {user, router, beforeLeave} = await setup()
    await act(() => router.navigate('/?node=12&q=насос'))
    expect(router.state.location.search).toContain('q=')
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(() => router.navigate('/?node=13'))
    expect(router.state.location.search).toContain('node=12')
    await user.click(await screen.findByRole('button', {name: 'Отмена'}))
    expect(router.state.location.search).toContain('node=12')
    await act(() => router.navigate('/?node=13'))
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await waitFor(() => expect(router.state.location.search).toBe('?node=13'))
    expect(beforeLeave.current).toBeNull()
})

test('чужая сессия не получает черновик и отложенную команду оператора', async () => {
    const {beforeLeave} = await setup()
    const proceed = vi.fn<() => void>()
    act(() => beforeLeave.current?.({proceed}))
    expect(await screen.findByRole('dialog')).toBeVisible()
    act(() => useSessionStore.setState({sessionId: Symbol()}))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(beforeLeave.current).toBeNull()
    expect(proceed).not.toHaveBeenCalled()
})

test('повторное нажатие Назад не сбрасывает уже открытое подтверждение', async () => {
    const {user, router} = await setup()
    await act(() => router.navigate(-1))
    await screen.findByRole('dialog', {name: 'Схема агрегата'})
    await act(() => router.navigate(-1))
    expect(router.state.location.search).toBe('?node=12')
    await user.click(screen.getByRole('button', {name: 'Нет'}))
    await waitFor(() => expect(router.state.location.search).toBe('?node=13'))
})

test('кнопка назад учитывает правки линии и открытых свойств вала', async () => {
    const {user, router, beforeLeave} = await setup()
    await user.dblClick(screen.getByRole('button', {name: /Вал/}))
    const field = await screen.findByLabelText('Название вала s')
    await act(() => router.navigate(-1))
    expect(router.state.location.search).toBe('?node=12')
    const dialog = await screen.findByRole('dialog', {name: 'Схема агрегата'})
    await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
    fireEvent.change(field, {target: {value: 'Ротор'}})
    await act(() => router.navigate(-1))
    expect(router.state.location.search).toBe('?node=12')
    expect(screen.queryByRole('dialog', {name: 'Схема агрегата'})).toBeNull()
    expect(field).toHaveValue('Ротор')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    await act(() => router.navigate(-1))
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await waitFor(() => expect(router.state.location.search).toBe('?node=13'))
    expect(beforeLeave.current).toBeNull()
})

test('Открытая карточка принимает детали догруженного диагноза, кнопка показывает актуальный список', async () => {
    const {user, loadDetails} = await setup()
    await user.dblClick(screen.getByRole('button', {name: 'Опора 1'}))
    const field = await screen.findByLabelText('Fo, Гц')
    act(loadDetails)
    await waitFor(() => expect(field).toHaveValue(42))
    await user.click(screen.getByRole('button', {name: /Параметры/}))
    expect(await screen.findByText('ДП из полной записи')).toBeInTheDocument()
})

test.each([
    ['нового диагноза', true, 42],
    ['подробностей прежнего диагноза', false, 24],
] as const)(
    'после загрузки %s в карточке остаётся новое название опоры и видна нужная частота',
    async (_, next, expected) => {
        const {user, loadDetails} = await setup(next)
        await user.dblClick(screen.getByRole('button', {name: 'Опора 1'}))
        const input = await screen.findByLabelText('Fo, Гц')
        fireEvent.change(input, {target: {value: '24'}})
        fireEvent.change(screen.getByLabelText('Название опоры f'), {target: {value: 'Передняя'}})
        act(loadDetails)
        await waitFor(() => expect(input).toHaveValue(expected))
        expect(screen.getByLabelText('Название опоры f')).toHaveValue('Передняя')
    },
)
