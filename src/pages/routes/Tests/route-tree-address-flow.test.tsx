import {fireEvent, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {apiMethods} from '@/shared/api'

import {openStd500, requests, savedEditorRoute, setStoredRoutes} from './editor-flow-fixture'

async function expectWholeRouteDeleteOnly(
    trigger: HTMLElement,
    user: ReturnType<typeof userEvent.setup>,
) {
    fireEvent.contextMenu(trigger)
    const menu = within(screen.getByRole('menu'))
    expect(menu.getAllByRole('menuitem')).toHaveLength(1)
    expect(menu.getByRole('menuitem', {name: 'Удалить весь маршрут'})).toBeVisible()
    await user.keyboard('{Escape}')
}

test.each([
    {fulcrumNo: 1, direction: 'Bend', label: 'Изгиб', disclosure: 'Изгиб'},
    {fulcrumNo: 0, direction: 'Horz', label: 'Опора 0', disclosure: 'Горизонтальное'},
    {fulcrumNo: null, direction: 'Horz', label: 'Опора —', disclosure: 'Горизонтальное'},
])(
    'открывает функции исторической ветки «$label» без команд над веткой',
    async ({fulcrumNo, direction, label, disclosure}) => {
        const user = userEvent.setup()
        const item = savedEditorRoute.items[0]!
        // Серверное чтение принимает исторические адреса, которых нет в каноническом снимке.
        const standard = {
            ...item.measurementConfig.standard,
            fulcrumNo,
            direction,
        } as typeof item.measurementConfig.standard
        setStoredRoutes([
            {
                ...savedEditorRoute,
                items: [{...item, measurementConfig: {standard}}],
            },
        ])
        await openStd500('/routes?node=unit%3A12&route=8')
        const tree = within(screen.getByRole('navigation', {name: 'Функции маршрута'}))
        const toolbar = within(screen.getByRole('toolbar', {name: 'Действия редактора'}))
        const branch = tree.getByRole('button', {name: label})

        fireEvent.click(branch)
        expect(toolbar.queryByRole('button', {name: /Копировать маршрут/})).not.toBeInTheDocument()
        expect(
            toolbar.queryByRole('button', {name: /Удалить маршрут (опоры|направления)/}),
        ).not.toBeInTheDocument()
        expect(
            toolbar.queryByRole('button', {
                name: /Добавить (маршрут направления|функцию измерения)/,
            }),
        ).not.toBeInTheDocument()
        expect(branch).toBeDisabled()

        const disclosureButton = tree.getByRole('button', {name: 'Раскрыть ' + disclosure})
        await expectWholeRouteDeleteOnly(branch, user)
        await expectWholeRouteDeleteOnly(disclosureButton, user)

        await user.click(disclosureButton)
        const functionButton = tree.getByRole('button', {name: /· №81$/})
        await user.click(functionButton)
        expect(functionButton).toHaveAttribute('aria-current', 'true')
        expect(
            requests.some(({method}) => method === apiMethods.std500RouteEditorMutationRequest),
        ).toBe(false)
    },
)
