import {act, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {apiMethods} from '@/shared/api'

import {
    openStd500,
    requests,
    savedEditorRoute,
    setStoredRoutes,
} from '../../../Tests/editor-flow-fixture'

test('параметры функции доступны сразу, отмена восстанавливает значения без запроса', async () => {
    const user = userEvent.setup()
    await openStd500()
    expect(await screen.findByText('Завод / Цех / 1234 - Насос')).toBeVisible()
    expect(screen.queryByText('Насос / Маршруты / Основной')).not.toBeInTheDocument()
    const form = screen.getByRole('form', {name: 'Параметры функции СТД-500'})
    expect(form).toBeVisible()
    expect(within(form).queryByRole('spinbutton', {name: 'Номер опоры'})).not.toBeInTheDocument()
    expect(within(form).queryByRole('combobox', {name: 'Направление'})).not.toBeInTheDocument()
    const headerActions = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    const tools = screen.getByRole('toolbar', {name: 'Действия редактора'})
    const workingBase = within(tools).getByRole('button', {
        name: 'Загрузить маршрут из рабочей базы',
    })
    const etalon = within(tools).getByRole('button', {name: 'Загрузить маршрут из эталона'})
    expect(workingBase.parentElement?.nextElementSibling).toBe(etalon.parentElement)
    expect(workingBase.querySelector('svg')?.getAttribute('class')).not.toBe(
        etalon.querySelector('svg')?.getAttribute('class'),
    )
    expect(etalon).toBeEnabled()
    expect(headerActions.getByRole('button', {name: 'Стандартный маршрут'})).toBeInTheDocument()
    expect(headerActions.getByRole('button', {name: 'Отменить изменения'})).toBeInTheDocument()
    expect(headerActions.getByRole('button', {name: 'Сохранить'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Редактировать функцию'})).not.toBeInTheDocument()
    const mode = screen.getByRole('combobox', {name: 'Режим измерения'})
    expect(mode).toBeEnabled()
    expect(mode).toHaveTextContent('НЧ')
    const name = screen.getByRole('textbox', {name: 'Имя в маршруте'})
    const analyzerName = screen.getByRole('textbox', {name: 'Имя в анализаторе'})
    expect(name).not.toHaveAttribute('readonly')
    expect(name).toHaveValue('Си1000п')
    expect(analyzerName).toHaveAttribute('readonly')
    expect(analyzerName).toHaveValue('Сиг 1000Гц')
    expect(screen.queryByRole('spinbutton', {name: 'Верхняя частота, Гц'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    expect(name).toHaveValue('Си1000о12.5')
    expect(analyzerName).toHaveValue('Огиб 12.5кГц')
    expect(etalon).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Отменить изменения'})).toBeEnabled()
    await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toHaveTextContent('НЧ')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(
        requests.some((request) => request.method === apiMethods.std500RouteEditorMutationRequest),
    ).toBe(false)
    await user.click(screen.getByRole('button', {name: /· №82$/}))
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toHaveTextContent('Огибающая')
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Си1000о12.5')
    expect(screen.queryByRole('textbox', {name: 'Верхняя частота, кГц'})).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', {name: 'Тип данных'})).toHaveTextContent('Сигнал')
})

test('смена функции и возврат по истории сразу показывают параметры выбранной строки', async () => {
    const user = userEvent.setup()
    const router = await openStd500()
    await user.click(screen.getByRole('button', {name: /· №82$/}))
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toHaveTextContent('Огибающая')
    await act(async () => {
        await router.navigate(-1)
    })
    await waitFor(() =>
        expect(screen.getByRole('button', {name: /· №81$/})).toHaveAttribute(
            'aria-current',
            'true',
        ),
    )
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toHaveTextContent('НЧ')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
})

test('СТД-500 сохраняет обе отредактированные функции за одну запись маршрута', async () => {
    const user = userEvent.setup()
    setStoredRoutes([
        {
            ...savedEditorRoute,
            items: savedEditorRoute.items.filter(({id}) => id === 81 || id === 85),
        },
    ])
    const router = await openStd500()
    const name = screen.getByRole('textbox', {name: 'Имя в маршруте'})
    await user.clear(name)
    await user.type(name, 'Моё имя')
    const changeMode = async () => {
        await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
        await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    }

    await changeMode()
    expect(name).toHaveValue('Моё имя')
    expect(screen.getByRole('textbox', {name: 'Имя в анализаторе'})).toHaveValue('Огиб 12.5кГц')
    expect(screen.getByRole('button', {name: 'Моё имя · №81'})).toBeInTheDocument()
    await act(() => router.navigate('/routes?node=unit%3A12&route=8&function=85'))
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toHaveTextContent('НЧ')
    await changeMode()
    const writes = () => requests.filter(({method}) => method === apiMethods.std500RouteSaveRequest)
    expect(writes()).toEqual([])
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await screen.findByText('Маршрут сохранён.')
    expect(writes()).toHaveLength(1)
    expect(writes()[0]?.data).toMatchObject({
        measureRoute: {
            items: [
                {
                    id: 81,
                    measurementConfig: {
                        standard: {mode: 'Rounded', upperFreq: 1000, displayName: 'Моё имя'},
                    },
                },
                {id: 85, measurementConfig: {standard: {mode: 'Rounded', upperFreq: 1000}}},
            ],
        },
    })
    await act(() => router.navigate('/routes?node=unit%3A12&route=8&function=81'))
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Моё имя')
})
