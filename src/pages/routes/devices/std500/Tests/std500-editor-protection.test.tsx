import {act, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {apiMethods} from '@/shared/api'

import {
    editStd500,
    openStd500,
    requests,
    respondToSave,
    respondWith,
} from '../../../Tests/editor-flow-fixture'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'

const mutations = () =>
    requests.filter((request) => request.method === apiMethods.std500RouteEditorMutationRequest)

test('ошибка проверки при сохранении оставляет редактор и параметры функции', async () => {
    const user = userEvent.setup()
    const router = await openStd500('/routes?node=unit%3A12&route=8&function=85')
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    respondToSave(() => {
        throw new Error('STD500: отказ сервера')
    })
    await act(async () => {
        await router.navigate('/data-import?node=unit%3A12')
    })
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', {name: 'Сохранить и перейти'}))
    await screen.findByText(/Сохранение не подтверждено\./)
    expect(router.state.location.pathname).toBe('/routes')
    await user.click(within(dialog).getByRole('button', {name: 'Остаться'}))
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toHaveTextContent('Огибающая')
    expect(screen.getByRole('form', {name: 'Параметры функции СТД-500'})).toBeVisible()
})

test('во время мутации блокирует повторные команды и смену контекста', async () => {
    const user = userEvent.setup()
    const router = await openStd500()
    await editStd500()
    let release!: () => void
    respondWith(async (route, mutation) => {
        await new Promise<void>((resolve) => {
            release = resolve
        })
        return {
            ...route,
            items: serverPreviewResponse(route, [mutation.targetFulcrumNo!]).measureRoute.items,
        }
    })
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    const number = screen.getByRole('spinbutton', {name: 'Номер опоры'})
    await user.clear(number)
    await user.type(number, '7')
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await waitFor(() => expect(mutations()).toHaveLength(1))
    expect(screen.getByRole('button', {name: 'Добавление…'})).toBeDisabled()
    await act(async () => {
        await router.navigate('/routes?node=unit%3A12&route=8&function=82')
    })
    expect(await screen.findByRole('button', {name: 'Перейти без сохранения'})).toBeDisabled()
    await user.click(screen.getByRole('button', {name: 'Остаться'}))
    await act(async () => release())
    expect(await screen.findByText('Есть несохранённые изменения')).toBeVisible()
    expect(screen.queryByText('Состав маршрута обновлён.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Опора 7'})).toBeVisible()
    expect(mutations()).toHaveLength(1)
    expect(mutations()[0]!.data).toMatchObject({
        measureRoute: {items: []},
        mutation: {action: 'add-fulcrum-standard', targetFulcrumNo: 7},
    })
})
