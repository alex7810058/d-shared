import {fireEvent, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {openStd500, requests, respondWith} from '../../../Tests/editor-flow-fixture'
import {unitWithNumbers} from '../../../Tests/fulcrum-fixture'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'

const mutations = () =>
    requests.filter((request) => request.method === apiMethods.std500RouteEditorMutationRequest)

function configuration(numbers: number[] | Error) {
    const request = vi.spyOn(diezApi, 'request')
    const previous = request.getMockImplementation()!
    request.mockImplementation((input, parse) => {
        if (input.iface === apiIfaces.unit && input.method === apiMethods.getList) {
            requests.push(input)
            if (numbers instanceof Error) return Promise.reject(numbers)
            return Promise.resolve(
                parse([{...unitWithNumbers(12, numbers), unitid: '1234', name: 'Насос'}]),
            )
        }
        return previous(input, parse)
    })
    respondWith((route, mutation) => ({
        ...route,
        items: serverPreviewResponse(route, [mutation.targetFulcrumNo!]).measureRoute.items,
    }))
}

test('выбирает реальный номер опоры из конфигурации и отправляет его только после добавления', async () => {
    configuration([4, 9])
    const user = userEvent.setup()
    await openStd500()
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    expect(screen.getByRole('spinbutton', {name: 'Номер опоры'})).toHaveValue(1)
    const fromConfiguration = screen.getByRole('tab', {name: 'Из конфигурации'})
    await waitFor(() => expect(fromConfiguration).toBeEnabled())
    await user.click(fromConfiguration)
    await user.click(screen.getByRole('combobox', {name: 'Номер опоры'}))
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['4', '9'])
    await user.click(screen.getByRole('option', {name: '9'}))
    expect(mutations()).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await screen.findByRole('button', {name: 'Опора 9'})
    expect(mutations()).toHaveLength(1)
    expect(mutations()[0]!.data).toMatchObject({
        measureRoute: {items: []},
        mutation: {action: 'add-fulcrum-standard', targetFulcrumNo: 9},
    })
    expect(
        requests.filter((request) => request.method === apiMethods.std500RouteSaveRequest),
    ).toHaveLength(0)
})

test('сохраняет ввод по номеру по умолчанию и проверку диапазона 1–32767', async () => {
    configuration([4, 9])
    const user = userEvent.setup()
    await openStd500()
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    expect(screen.getByRole('tab', {name: 'По номеру'})).toHaveAttribute('aria-selected', 'true')
    const number = screen.getByRole('spinbutton', {name: 'Номер опоры'})
    expect(number).toHaveAttribute('max', '32767')
    await user.clear(number)
    await user.type(number, '32768')
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    expect(await screen.findByRole('alert')).toHaveTextContent(
        'Укажите целый номер опоры от 1 до 32767',
    )
    expect(mutations()).toHaveLength(0)
    await user.clear(number)
    await user.type(number, '7')
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await screen.findByRole('button', {name: 'Опора 7'})
    expect(mutations()[0]!.data).toMatchObject({
        mutation: {action: 'add-fulcrum-standard', targetFulcrumNo: 7},
    })
})

test('при ошибке конфигурации объясняет отказ списка и позволяет добавить опору по номеру', async () => {
    configuration(new Error('Конфигурация недоступна'))
    const user = userEvent.setup()
    await openStd500()
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    const form = within(screen.getByRole('form', {name: 'Добавить маршрут опоры'}))
    expect(
        await form.findByText('Не удалось загрузить опоры из конфигурации. Укажите номер вручную.'),
    ).toBeVisible()
    expect(form.getByRole('tab', {name: 'Из конфигурации'})).toBeDisabled()
    const number = form.getByRole('spinbutton', {name: 'Номер опоры'})
    expect(number).toBeEnabled()
    await user.clear(number)
    await user.type(number, '11')
    expect(mutations()).toHaveLength(0)
    await user.click(form.getByRole('button', {name: 'Добавить'}))
    await screen.findByRole('button', {name: 'Опора 11'})
    expect(mutations()[0]!.data).toMatchObject({
        mutation: {action: 'add-fulcrum-standard', targetFulcrumNo: 11},
    })
})

test.each(['fulcrum', 'direction'] as const)(
    'номер опоры при добавлении из %s остаётся только для чтения',
    async (kind) => {
        configuration([4, 9])
        const user = userEvent.setup()
        await openStd500()
        fireEvent.contextMenu(
            screen.getByRole('button', {name: kind === 'fulcrum' ? 'Опора 1' : 'Горизонтальное'}),
        )
        await user.click(
            screen.getByRole('menuitem', {
                name:
                    kind === 'fulcrum'
                        ? 'Добавить маршрут направления'
                        : 'Добавить функцию измерения',
            }),
        )
        expect(screen.getByRole('spinbutton', {name: 'Номер опоры'})).toHaveAttribute('readonly')
        expect(screen.queryByRole('tab', {name: 'Из конфигурации'})).not.toBeInTheDocument()
        expect(mutations()).toHaveLength(0)
    },
)
