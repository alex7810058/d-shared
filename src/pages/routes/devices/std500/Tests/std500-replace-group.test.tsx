import {fireEvent, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {apiMethods} from '@/shared/api'

import {
    openStd500,
    requests,
    respondWith,
    savedEditorRoute,
    setStoredRoutes,
} from '../../../Tests/editor-flow-fixture'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'

const mutations = () =>
    requests.filter((request) => request.method === apiMethods.std500RouteEditorMutationRequest)
const writes = () =>
    requests.filter((request) => request.method === apiMethods.std500RouteSaveRequest)

test.each(['direction', 'function'] as const)(
    'замена %s требует подтверждения, сохраняет ID слота и соседние настройки без автоматической записи',
    async (scope) => {
        const user = userEvent.setup()
        const items = savedEditorRoute.items.map((item) => ({
            ...item,
            tagAddr: `Сохранённый адрес ${item.id}`,
            measurementConfig: {
                standard: {
                    ...item.measurementConfig.standard,
                    comment: `Комментарий ${item.id}`,
                    thresholdWarning: 23,
                },
            },
        }))
        setStoredRoutes([{...savedEditorRoute, items}])
        respondWith((route, mutation) => ({
            ...route,
            items: serverPreviewResponse(route, [1]).measureRoute.items.filter((item) => {
                const body = item.measurementConfig.standard
                return (
                    body.direction === 'Vert' &&
                    (mutation.action === 'add-direction-standard' || body.mode === 'Ordinary')
                )
            }),
        }))
        const router = await openStd500()
        fireEvent.contextMenu(
            screen.getByRole('button', {
                name: scope === 'direction' ? 'Опора 1' : 'Вертикальное',
            }),
        )
        await user.click(
            screen.getByRole('menuitem', {
                name:
                    scope === 'direction'
                        ? 'Добавить маршрут направления'
                        : 'Добавить функцию измерения',
            }),
        )
        await user.click(screen.getByRole('button', {name: 'Добавить'}))
        const title =
            scope === 'direction'
                ? 'На направлении «Вертикальное» опоры №1 есть маршрут. Заменить?'
                : 'На опоре №1 уже есть функция «Вертикальное / Прямой». Заменить?'
        let dialog = await screen.findByRole('dialog', {name: title})
        expect(mutations()).toHaveLength(0)
        await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
        await waitFor(() => expect(dialog).not.toBeInTheDocument())
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('81')
        expect(screen.queryByText('Без локальных изменений')).not.toBeInTheDocument()
        expect(writes()).toHaveLength(0)
        await user.click(screen.getByRole('button', {name: 'Добавить'}))
        dialog = await screen.findByRole('dialog', {name: title})
        await user.click(within(dialog).getByRole('button', {name: 'Заменить'}))
        await waitFor(() => expect(dialog).not.toBeInTheDocument())
        expect(mutations()).toHaveLength(1)
        expect(mutations()[0]!.data).toMatchObject({
            measureRoute: {items: []},
            mutation: {
                action: scope === 'direction' ? 'add-direction-standard' : 'add-function',
                targetFulcrumNo: 1,
                targetDirection: 'Vert',
            },
        })
        expect(writes()).toHaveLength(0)
        const selectedName = scope === 'function' ? /№83$/ : 'Вертикальное'
        await waitFor(
            () =>
                expect(screen.getByRole('button', {name: selectedName})).toHaveAttribute(
                    'aria-current',
                    'true',
                ),
            {timeout: 3000},
        )
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() => expect(writes()).toHaveLength(1))
        const actual = (writes()[0]!.data as {measureRoute: {items: typeof items}}).measureRoute
            .items
        const neighborIds = scope === 'direction' ? [81, 82, 85] : [81, 82, 84, 85]
        expect(actual.filter((item) => neighborIds.includes(item.id))).toEqual(
            items.filter((item) => neighborIds.includes(item.id)),
        )
        expect(actual.map((item) => item.id)).toEqual([81, 82, 83, 84, 85])
        expect(actual.find((item) => item.id === 83)?.measurementConfig.standard.comment).toBe(
            'Сформировано сервером',
        )
    },
    15_000,
)

test('копирование направления сохраняет независимый буфер опоры', async () => {
    const user = userEvent.setup()
    await openStd500()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(screen.getByRole('menuitem', {name: 'Копировать маршрут опоры'}))
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Горизонтальное'}))
    await user.click(screen.getByRole('menuitem', {name: 'Копировать маршрут направления'}))
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    const pasteFulcrum = screen.getByRole('menuitem', {name: 'Вставить маршрут опоры'})
    expect(pasteFulcrum).not.toHaveAttribute('data-disabled')
    await user.click(pasteFulcrum)
    await waitFor(() => expect(mutations()).toHaveLength(1))
    expect(mutations()[0]!.data).toMatchObject({
        mutation: {
            action: 'paste-fulcrum',
            clipboardItems: savedEditorRoute.items,
        },
    })
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Вертикальное'}))
    await user.click(screen.getByRole('menuitem', {name: 'Вставить маршрут направления'}))
    await waitFor(() => expect(mutations()).toHaveLength(2))
    expect(mutations()[1]!.data).toMatchObject({
        mutation: {
            action: 'paste-direction',
            targetDirection: 'Vert',
            clipboardItems: savedEditorRoute.items.filter(
                (item) => item.measurementConfig.standard.direction === 'Horz',
            ),
        },
    })
    expect(writes()).toHaveLength(0)
})
