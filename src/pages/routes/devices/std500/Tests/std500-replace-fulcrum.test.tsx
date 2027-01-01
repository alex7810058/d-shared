import {act, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {apiMethods, ApiResponseError, queryClient, queryKeys} from '@/shared/api'

import {
    openStd500,
    requests,
    respondToSave,
    respondWith,
    savedEditorRoute,
    setStoredRoutes,
} from '../../../Tests/editor-flow-fixture'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'

const mutations = () =>
    requests.filter((request) => request.method === apiMethods.std500RouteEditorMutationRequest)
const writes = () =>
    requests.filter((request) => request.method === apiMethods.std500RouteSaveRequest)

async function addFulcrum(user: ReturnType<typeof userEvent.setup>, number: number) {
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    const field = screen.getByRole('spinbutton', {name: 'Номер опоры'})
    if ((field as HTMLInputElement).valueAsNumber !== number) {
        await user.clear(field)
        await user.type(field, String(number))
    }
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
}

const confirmation = (number: number) =>
    screen.findByRole('dialog', {name: `На опоре №${number} есть маршрут. Заменить?`})

test.each(['отказ', 'закрытие'])(
    '%s сохраняет состав, выбор и статус черновика',
    async (action) => {
        const user = userEvent.setup()
        const router = await openStd500()
        const tree = screen.getByRole('navigation', {name: 'Функции маршрута'})
        const buttons = within(tree)
            .getAllByRole('button')
            .map((button) => button.textContent)
        await addFulcrum(user, 1)
        const dialog = await confirmation(1)
        expect(dialog).toHaveAccessibleDescription(
            'Функции этой опоры будут заменены стандартным набором СТД-500.',
        )
        if (action === 'отказ')
            await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
        else await user.keyboard('{Escape}')
        await waitFor(() => expect(dialog).not.toBeInTheDocument())
        expect(
            within(tree)
                .getAllByRole('button')
                .map((button) => button.textContent),
        ).toEqual(buttons)
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('81')
        expect(within(tree).getByRole('button', {name: /№81$/})).toHaveAttribute(
            'aria-current',
            'true',
        )
        expect(screen.queryByText('Без локальных изменений')).not.toBeInTheDocument()
        expect(mutations()).toHaveLength(0)
        expect(writes()).toHaveLength(0)
    },
)

test('закрывает подтверждение, если за время ожидания изменился сохранённый маршрут', async () => {
    const user = userEvent.setup()
    await openStd500()
    await addFulcrum(user, 1)
    const dialog = await confirmation(1)
    setStoredRoutes([
        {
            ...savedEditorRoute,
            items: [{...savedEditorRoute.items[0]!, tagAddr: 'Изменено другим оператором'}],
        },
    ])
    await act(() => queryClient.refetchQueries({queryKey: queryKeys.routesEditor.list(12, false)}))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(mutations()).toHaveLength(0)
    expect(writes()).toHaveLength(0)
})

test.each([5, 1])('заменяет набор из %i функций и сохраняет соседнюю опору', async (count) => {
    const user = userEvent.setup()
    const neighbor = {
        ...serverPreviewResponse(savedEditorRoute, [2]).measureRoute.items[0]!,
        id: 91,
        sortOrder: count,
        tagAddr: 'Адрес соседней опоры',
    }
    const original =
        count === 5
            ? [...savedEditorRoute.items]
            : [{...savedEditorRoute.items.at(-1)!, sortOrder: 0}]
    original[0] = {...original[0]!, tagAddr: 'Ранее заданный адрес'}
    const generated = serverPreviewResponse(savedEditorRoute, [1]).measureRoute.items
    setStoredRoutes([{...savedEditorRoute, items: [...original, neighbor]}])
    respondWith((route) => ({...route, items: generated}))
    const router = await openStd500(`/routes?node=unit%3A12&route=8&function=${original[0]!.id}`)
    await addFulcrum(user, 1)
    const dialog = await confirmation(1)
    await user.click(within(dialog).getByRole('button', {name: 'Заменить'}))
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Опора 1'})).toHaveAttribute(
            'aria-current',
            'true',
        ),
    )
    expect(screen.getByRole('button', {name: 'Опора 2'})).toBeVisible()
    expect(screen.getByText('Есть несохранённые изменения', {selector: 'header p'})).toBeVisible()
    expect(mutations()).toHaveLength(1)
    expect(mutations()[0]!.data).toMatchObject({
        measureRoute: {items: []},
        mutation: {action: 'add-fulcrum-standard', targetFulcrumNo: 1},
    })
    expect(writes()).toHaveLength(0)
    if (count === 5) {
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await screen.findByText('Маршрут сохранён.')
    } else {
        await act(() => router.navigate('/data-import?node=unit%3A12'))
        await user.click(await screen.findByRole('button', {name: 'Сохранить и перейти'}))
    }
    const destination = count === 5 ? '/routes' : '/data-import'
    await waitFor(() => expect(router.state.location.pathname).toBe(destination))
    expect(writes()).toHaveLength(1)
    const expectedIds = count === 5 ? [81, 82, 83, 84, 85] : [-1, -2, -3, -4, 85]
    const expectedTarget = generated.map((item, index) => ({
        ...item,
        id: expectedIds[index],
        sortOrder: index + (count === 5 ? 0 : neighbor.sortOrder + 1),
    }))
    expect(writes()[0]!.data).toMatchObject({
        measureRoute: {
            items: count === 5 ? [...expectedTarget, neighbor] : [neighbor, ...expectedTarget],
        },
    })
})

test('добавляет свободную опору с номером из конфигурации и повторно заменяет её до записи', async () => {
    const user = userEvent.setup()
    const existing = serverPreviewResponse(savedEditorRoute, [2]).measureRoute.items.map(
        (item, index) => ({...item, id: 81 + index}),
    )
    setStoredRoutes([{...savedEditorRoute, items: existing}])
    respondWith((route, mutation) => ({
        ...route,
        items: [
            ...route.items,
            ...serverPreviewResponse(route, [mutation.targetFulcrumNo!]).measureRoute.items,
        ],
    }))
    await openStd500()
    await addFulcrum(user, 1)
    const support = await screen.findByRole('button', {name: 'Опора 1'})
    await waitFor(() => expect(support).toHaveAttribute('aria-current', 'true'))
    await addFulcrum(user, 1)
    const dialog = await confirmation(1)
    expect(mutations()).toHaveLength(1)
    await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(support).toHaveAttribute('aria-current', 'true')
    expect(screen.getByText('Есть несохранённые изменения', {selector: 'header p'})).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    const reopened = await confirmation(1)
    await user.click(within(reopened).getByRole('button', {name: 'Заменить'}))
    await waitFor(() => expect(reopened).not.toBeInTheDocument())
    await user.click(
        within(support.closest('[data-slot="collapsible"]')!).getByRole('button', {
            name: 'Раскрыть Горизонтальное',
        }),
    )
    expect(screen.getByRole('button', {name: /№-6$/})).toBeVisible()
    expect(screen.queryByRole('button', {name: /№-1$/})).not.toBeInTheDocument()
    expect(writes()).toHaveLength(0)
})

test('отказ API из-за связи с диагностикой оставляет замену в черновике', async () => {
    const user = userEvent.setup()
    const original = savedEditorRoute.items.at(-1)!
    const linked = {
        ...original,
        id: 99,
        measurementConfig: {
            standard: {...original.measurementConfig.standard, mode: 'Rounded' as const},
        },
    }
    setStoredRoutes([{...savedEditorRoute, items: [...savedEditorRoute.items, linked]}])
    respondWith((route) => ({...route, ...serverPreviewResponse(route, [1]).measureRoute}))
    respondToSave(() => {
        throw new ApiResponseError(
            'std500RouteSaveRequest: item 99 is referenced by diagnosis_route_item',
        )
    })
    await openStd500()
    await addFulcrum(user, 1)
    const dialog = await confirmation(1)
    await user.click(within(dialog).getByRole('button', {name: 'Заменить'}))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(
        await screen.findByText(/Функция №99 используется в диагностическом маршруте/),
    ).toBeVisible()
    expect(screen.getByText('Есть несохранённые изменения', {selector: 'header p'})).toBeVisible()
    expect(screen.queryByText('Проверьте результат сохранения')).not.toBeInTheDocument()
})
