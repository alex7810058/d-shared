import {act, fireEvent, screen, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, queryClient, queryKeys} from '@/shared/api'
import {readWorkspacePosition} from '@/shared/lib/workspace-position'

import {mount, setup} from './fixtures/editor-selection'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    useSessionStore.getState().clearSession()
    localStorage.clear()
})

test('при удалении эталона извне не закрывает ввод в карточке довеска', async () => {
    const {user, removeExternally, errors} = setup(true)
    await user.click(await screen.findByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: /Редактировать вал/}))
    const toggle = screen.queryByRole('button', {name: 'Довески', expanded: false})
    if (toggle) await user.click(toggle)
    await user.click(screen.getByRole('button', {name: 'Добавить довесок'}))
    const input = screen.getByLabelText('Количество рабочих тел')
    await user.clear(input)
    await user.type(input, '8')
    removeExternally()
    await act(() =>
        queryClient.invalidateQueries({queryKey: queryKeys.database.standard('unit:standard:20')}),
    )
    await waitFor(() =>
        expect(errors).toHaveBeenCalledWith(
            expect.stringContaining('Правки остались в редакторе.'),
        ),
    )
    expect(screen.getByLabelText('Количество рабочих тел')).toHaveValue(8)
})

test.each([false, true])(
    'поздний ответ об удалении не снимает выбор другой машины (эталон %s)',
    async (standard) => {
        const {router, user, request} = setup(standard)
        await screen.findByLabelText('Редактор агрегата')
        await user.click(
            await screen.findByRole('button', {
                name: standard ? 'Удалить эталон' : 'Удалить агрегат',
            }),
        )
        const transport = request.getMockImplementation()!
        let done = () => {}
        const wait = new Promise<void>((resolve) => {
            done = resolve
        })
        request.mockImplementationOnce(async (args, parse) => {
            await wait
            return transport(args, parse)
        })
        await user.click(
            screen.getByRole('button', {name: standard ? 'Удалить' : 'Подтвердить удаление'}),
        )
        const selection =
            'node=unit:21&dbBlock=b1' + (standard ? '&referenceNode=unit:standard:20' : '')
        await act(() => router.navigate('/database?' + selection))
        await act(async () => {
            done()
            await wait
        })
        await waitFor(() => {
            const stale = standard
                ? new URLSearchParams(router.state.location.search).has('referenceNode')
                : !!screen.queryByRole('button', {name: 'ag11 - Агрегат'})
            expect(stale).toBe(false)
        })
        expect(new URLSearchParams(router.state.location.search).get('node')).toBe('unit:21')
        expect(new URLSearchParams(router.state.location.search).get('dbBlock')).toBe('b1')
        expect(await screen.findByLabelText('Название блока')).toHaveValue('Блок')
    },
)

test.each(['Свойства', 'Удалить'])(
    'отказ в меню эталона «%s» выводит причину без кода',
    async (action) => {
        const {user, request, errors} = setup(true)
        await screen.findByLabelText('Редактор агрегата')
        fireEvent.contextMenu(await screen.findByRole('button', {name: '20 - Эталон А'}))
        request.mockRejectedValueOnce(Error('ETALON_NOT_FOUND: 20'))
        await user.click(await screen.findByRole('menuitem', {name: action}))
        if (action === 'Удалить') await user.click(screen.getByRole('button', {name: 'Удалить'}))
        expect(await screen.findByRole('alert')).toHaveTextContent('Эталон удалён или недоступен.')
        expect(errors).toHaveBeenCalledWith('Эталон удалён или недоступен.')
        expect(screen.getByLabelText('Редактор агрегата')).toBeInTheDocument()
    },
)

for (const standard of [false, true]) {
    const title = standard ? 'Эталон' : 'Агрегат'
    test(
        title +
            ' при входе со старым адресом очищает и недоступную запись другого дерева при переходе',
        async () => {
            const {user, router, errors} = setup(standard, true)
            const params = () => new URLSearchParams(router.state.location.search)
            await waitFor(() =>
                expect(params().has(standard ? 'referenceNode' : 'node')).toBe(false),
            )
            await user.click(screen.getByRole('tab', {name: standard ? 'Агрегаты' : 'Эталоны'}))
            await waitFor(() =>
                expect(params().has(standard ? 'node' : 'referenceNode')).toBe(false),
            )
            expect(
                screen.queryByText(/ETALON_NOT_FOUND|Не удалось загрузить агрегат/),
            ).not.toBeInTheDocument()
            expect(errors).not.toHaveBeenCalled()
        },
    )

    test(title + ' сохраняет черновик, если запись убрали в другом окне', async () => {
        const {user, router, errors, removeExternally} = setup(standard)
        const previous = router.state.location.search
        await user.type(await screen.findByLabelText('Название блока'), ' правка')
        removeExternally()
        const key = standard
            ? queryKeys.database.standard('unit:standard:20')
            : queryKeys.database.aggregate(20)
        await act(() => queryClient.invalidateQueries({queryKey: key}))
        expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
        expect(router.state.location.search).toBe(previous)
        await waitFor(() =>
            expect(errors).toHaveBeenCalledWith(
                expect.stringContaining('Правки остались в редакторе.'),
            ),
        )
        expect(errors).not.toHaveBeenCalledWith(
            expect.stringMatching(/войти заново|ETALON_NOT_FOUND/),
        )
    })

    test(
        title + ' открывает новый блок сразу и сохраняет поля соседей при переключении',
        async () => {
            const {user} = setup(standard)
            const add = await screen.findByRole('button', {name: 'Добавить блок'})
            await user.click(add)
            expect(screen.getByLabelText('Название блока')).toHaveValue('Блок 2')
            await user.type(screen.getByLabelText('Название блока'), ' насос')
            await user.click(add)
            expect(screen.getByLabelText('Название блока')).toHaveValue('Блок 3')
            await user.click(screen.getByRole('button', {name: 'Блок 2 насос'}))
            expect(screen.getByLabelText('Название блока')).toHaveValue('Блок 2 насос')
            await user.click(screen.getByRole('button', {name: 'Блок'}))
            expect(screen.getByLabelText('Название блока')).toHaveValue('Блок')
            await user.click(screen.getByRole('button', {name: 'Отмена'}))
            expect(screen.queryByRole('button', {name: 'Блок 2 насос'})).not.toBeInTheDocument()
        },
    )

    test(
        title +
            ' после удаления исчезает из редактора и сохранённого адреса, выбор другого дерева остаётся',
        async () => {
            const {user, router, unmount, request, errors} = setup(standard)
            await screen.findByLabelText('Редактор агрегата')
            await user.click(
                await screen.findByRole('button', {
                    name: standard ? 'Удалить эталон' : 'Удалить агрегат',
                }),
            )
            await user.click(
                screen.getByRole('button', {name: standard ? 'Удалить' : 'Подтвердить удаление'}),
            )
            await waitFor(() =>
                expect(screen.queryByLabelText('Редактор агрегата')).not.toBeInTheDocument(),
            )
            const params = new URLSearchParams(router.state.location.search)
            expect(params.has('dbBlock')).toBe(false)
            expect(params.has(standard ? 'referenceNode' : 'node')).toBe(false)
            expect(params.get(standard ? 'node' : 'referenceNode')).toBe(
                standard ? 'unit:20' : 'unit:standard:20',
            )
            const key = standard
                ? queryKeys.database.standard('unit:standard:20')
                : queryKeys.database.aggregate(20)
            expect(queryClient.getQueryData(key)).toBeUndefined()
            const otherTab = standard ? 'Агрегаты' : 'Эталоны'
            await user.click(screen.getByRole('tab', {name: otherTab}))
            await screen.findByLabelText('Редактор агрегата')
            await user.click(screen.getByRole('tab', {name: standard ? 'Эталоны' : 'Агрегаты'}))
            await screen.findByText(
                standard ? 'Выберите эталон в дереве.' : 'Выберите агрегат в дереве оборудования.',
            )
            const saved = readWorkspacePosition(1)!
            expect(saved).not.toContain(standard ? 'referenceNode=' : 'node=')
            unmount()
            queryClient.clear()
            mount(saved, true)
            expect(await screen.findByText(standard ? 'Эталоны отсутствуют.' : 'Цех')).toBeVisible()
            expect(
                screen.queryByText(
                    /Сохранённый объект не найден|ETALON_NOT_FOUND|Не удалось загрузить агрегат/,
                ),
            ).not.toBeInTheDocument()
            expect(errors).not.toHaveBeenCalled()
            expect(
                request.mock.calls.filter(([args]) => args.method === apiMethods.getEtalon),
            ).toHaveLength(1)
            expect(
                request.mock.calls.filter(
                    ([args]) => args.iface === apiIfaces.unit && args.where === 'id = 20',
                ),
            ).toHaveLength(1)
        },
    )
}

test('удаление соседней машины из меню оставляет открытый агрегат и его путь', async () => {
    const {user, router} = setup(false)
    await screen.findByLabelText('Редактор агрегата')
    const search = router.state.location.search
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'ag21 - Агрегат'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
    await user.click(screen.getByRole('button', {name: 'Подтвердить удаление'}))
    await waitFor(() =>
        expect(screen.queryByRole('button', {name: 'ag21 - Агрегат'})).not.toBeInTheDocument(),
    )
    expect(router.state.location.search).toBe(search)
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок')
})
