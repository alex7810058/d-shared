import {screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {apiMethods} from '@/shared/api'

import {
    openStd500,
    requests,
    respondToSave,
    savedEditorRoute,
    setStoredRoutes,
} from '../../../Tests/editor-flow-fixture'

const writes = () => requests.filter((row) => row.method === apiMethods.std500RouteSaveRequest)

test.each([false, true])(
    'подтверждение стандарта сразу сохраняет результат (пустой: %s)',
    async (empty) => {
        if (empty) setStoredRoutes([{...savedEditorRoute, items: []}])
        const router = await openStd500()
        const user = userEvent.setup()
        await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
        const dialog = screen.getByRole('dialog')
        expect(dialog).toHaveTextContent(empty ? /отсутствует.*Создать\?/ : /Заменить\?/)
        expect(dialog).toHaveTextContent(
            empty
                ? 'Будет создан стандартный набор функций.'
                : 'Текущий состав маршрута будет заменён стандартным набором функций.',
        )
        expect(writes()).toHaveLength(0)
        await user.click(within(dialog).getByRole('button', {name: 'Применить'}))
        await screen.findByText('Маршрут сохранён.')
        expect(writes()).toHaveLength(1)
        expect(writes()[0]!.data).toMatchObject({
            measureRoute: {items: expect.arrayContaining([expect.objectContaining({id: -1})])},
        })
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        expect(new URLSearchParams(router.state.location.search).get('function')).toBeNull()
        expect(
            requests
                .slice(
                    requests.findIndex((row) => row.method === apiMethods.std500RouteSaveRequest) +
                        1,
                )
                .some((row) => row.method === apiMethods.getMeasureRoutes),
        ).toBe(true)
    },
)

test('отмена стандарта не генерирует и не сохраняет маршрут', async () => {
    await openStd500()
    await userEvent.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await userEvent.click(screen.getByRole('button', {name: 'Оставить текущий'}))
    expect(writes()).toHaveLength(0)
    expect(requests.some((row) => row.method === apiMethods.std500RouteEditorMutationRequest)).toBe(
        false,
    )
})

test('неподтверждённая запись стандарта оставляет полученный состав и не повторяет запись', async () => {
    respondToSave(() => {
        throw new Error('Связь прервана')
    })
    await openStd500()
    await userEvent.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await userEvent.click(screen.getByRole('button', {name: 'Применить'}))
    await screen.findByText(/Сохранение не подтверждено/)
    expect(writes()).toHaveLength(1)
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await userEvent.click(screen.getByRole('button', {name: 'Раскрыть Горизонтальное'}))
    expect(screen.getByRole('button', {name: /· №-1$/})).toBeVisible()
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled(),
    )
    expect(writes()).toHaveLength(1)
})
