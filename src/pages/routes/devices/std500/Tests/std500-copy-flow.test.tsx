import {fireEvent, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {apiMethods} from '@/shared/api'

import {
    openStd500,
    requests,
    respondWith,
    savedEditorRoute,
} from '../../../Tests/editor-flow-fixture'

test('верхняя вставка доступна для скопированного направления на подходящей цели', async () => {
    const user = userEvent.setup()
    await openStd500()
    const toolbar = within(screen.getByRole('toolbar', {name: 'Действия редактора'}))
    const pasteDirection = () => toolbar.getByRole('button', {name: 'Вставить маршрут направления'})

    await user.click(screen.getByRole('button', {name: 'Горизонтальное'}))
    expect(pasteDirection()).toBeDisabled()
    await user.click(toolbar.getByRole('button', {name: 'Копировать маршрут направления'}))
    await user.click(screen.getByRole('button', {name: 'Опора 1'}))
    expect(toolbar.getByRole('button', {name: 'Вставить маршрут опоры'})).toBeDisabled()

    await user.click(screen.getByRole('button', {name: 'Вертикальное'}))
    expect(pasteDirection()).toBeEnabled()
    await user.click(pasteDirection())
    const calls = () =>
        requests.filter(({method}) => method === apiMethods.std500RouteEditorMutationRequest)
    await waitFor(() => expect(calls()).toHaveLength(1))
    expect(calls()[0]!.data).toMatchObject({
        mutation: {
            action: 'paste-direction',
            targetFulcrumNo: 1,
            targetDirection: 'Vert',
            clipboardItems: expect.arrayContaining([expect.objectContaining({id: 81})]),
        },
    })
})

test('копирует направление и предлагает замену занятой цели; отмена не отправляет повторный запрос', async () => {
    const user = userEvent.setup()
    await openStd500()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Горизонтальное'}))
    await user.click(screen.getByRole('menuitem', {name: 'Копировать маршрут направления'}))
    respondWith(() => {
        throw new Error('STD500_PASTE_COLLISION:2')
    })
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Вертикальное'}))
    await user.click(screen.getByRole('menuitem', {name: 'Вставить маршрут направления'}))
    await screen.findByRole('dialog', {name: 'Цель уже содержит функции'})
    expect(screen.queryByRole('button', {name: 'Добавить с дублированием'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const calls = requests.filter((r) => r.method === apiMethods.std500RouteEditorMutationRequest)
    expect(calls).toHaveLength(1)
    expect(calls[0]!.data).toMatchObject({
        mutation: {action: 'paste-direction', targetFulcrumNo: 1, targetDirection: 'Vert'},
    })
})

test('подтверждение замены повторяет вставку с replace и сохраняет снимок буфера', async () => {
    const user = userEvent.setup()
    await openStd500()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Горизонтальное'}))
    await user.click(screen.getByRole('menuitem', {name: 'Копировать маршрут направления'}))
    respondWith((route, mutation) => {
        if (!mutation.collisionAction) throw new Error('STD500_PASTE_COLLISION:2')
        return {
            ...route,
            items: route.items.map((item) =>
                item.id === 83 ? {...savedEditorRoute.items[2]!, id: -1} : item,
            ),
        }
    })
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Вертикальное'}))
    await user.click(screen.getByRole('menuitem', {name: 'Вставить маршрут направления'}))
    await screen.findByRole('dialog', {name: 'Цель уже содержит функции'})
    await user.click(screen.getByRole('button', {name: 'Заменить'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const calls = requests.filter((r) => r.method === apiMethods.std500RouteEditorMutationRequest)
    expect(calls).toHaveLength(2)
    const first = (calls[0]!.data as {mutation: {clipboardItems: unknown}}).mutation
    const second = (
        calls[1]!.data as {mutation: {clipboardItems: unknown; collisionAction: string}}
    ).mutation
    expect(second.collisionAction).toBe('replace')
    expect(second.clipboardItems).toEqual(first.clipboardItems)
    await waitFor(
        () =>
            expect(screen.getByRole('button', {name: /· №-1$/})).toHaveAttribute(
                'aria-current',
                'true',
            ),
        {timeout: 3000},
    )
})

test('после копирования опоры можно выбрать номер новой цели', async () => {
    const user = userEvent.setup()
    await openStd500()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(screen.getByRole('menuitem', {name: 'Копировать маршрут опоры'}))
    fireEvent.contextMenu(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    await user.click(screen.getByRole('menuitem', {name: 'Вставить маршрут опоры'}))
    const dialog = await screen.findByRole('dialog', {name: 'Выберите цель вставки'})
    await user.clear(within(dialog).getByLabelText('Номер опоры'))
    await user.type(within(dialog).getByLabelText('Номер опоры'), '2')
    await user.click(screen.getByRole('button', {name: 'Вставить'}))
    await waitFor(() =>
        expect(
            requests.filter((r) => r.method === apiMethods.std500RouteEditorMutationRequest),
        ).toHaveLength(1),
    )
    expect(
        requests.filter((r) => r.method === apiMethods.std500RouteEditorMutationRequest)[0]!.data,
    ).toMatchObject({mutation: {action: 'paste-fulcrum', targetFulcrumNo: 2}})
})

test('выбор пустого направления отправляет его вместе со снимком скопированного направления', async () => {
    const user = userEvent.setup()
    await openStd500()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Горизонтальное'}))
    await user.click(screen.getByRole('menuitem', {name: 'Копировать маршрут направления'}))
    fireEvent.contextMenu(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    await user.click(screen.getByRole('menuitem', {name: 'Вставить маршрут направления'}))
    const dialog = await screen.findByRole('dialog', {name: 'Выберите цель вставки'})
    await user.clear(within(dialog).getByLabelText('Номер опоры'))
    await user.type(within(dialog).getByLabelText('Номер опоры'), '3')
    await user.click(screen.getByRole('combobox', {name: 'Направление'}))
    await user.click(screen.getByRole('option', {name: 'Осевое'}))
    await user.click(screen.getByRole('button', {name: 'Вставить'}))
    await waitFor(() =>
        expect(
            requests.filter((r) => r.method === apiMethods.std500RouteEditorMutationRequest),
        ).toHaveLength(1),
    )
    expect(
        requests.filter((r) => r.method === apiMethods.std500RouteEditorMutationRequest)[0]!.data,
    ).toMatchObject({
        mutation: {
            action: 'paste-direction',
            targetFulcrumNo: 3,
            targetDirection: 'Axial',
            clipboardItems: expect.arrayContaining([expect.objectContaining({id: 81})]),
        },
    })
})
