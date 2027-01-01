import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {queryClient} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {AggregateEditor} from '../ui/AggregateEditor'
import {nestedItems} from '../utils/nested-elements'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

test('выделение диапазона и применение упорядоченных опор к выбранным дефектам', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockImplementation(async (_base, draft) => [draft])
    const unit = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [{id: 'b', name: 'Блок'}],
        shafts: [],
        transmissions: [],
        fulcrums: [
            {id: 'f1', block: 'b', number: '1'},
            {id: 'f2', block: 'b', number: '2'},
        ],
        possible_defects: [
            {id: 'a', name: 'Первый на опорной плите', fulcrums: ['f1'], is_active: true},
            {id: 'b', block: 'b', name: 'Второй', fulcrums: ['f1'], is_active: false},
            {id: 'c', block: 'b', name: 'Третий', fulcrums: ['f1'], is_active: true},
        ],
    }
    const router = createMemoryRouter([{path: '/', element: <AggregateEditor original={unit} />}])
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await user.hover(screen.getByRole('button', {name: 'Как выделить несколько дефектов'}))
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/Ctrl.*Shift/)
    await user.unhover(screen.getByRole('button', {name: 'Как выделить несколько дефектов'}))
    await user.click(screen.getByRole('button', {name: 'Первый на опорной плите'}))
    fireEvent.click(screen.getByRole('button', {name: 'Третий'}), {shiftKey: true})
    expect(screen.getByText(/Выбрано дефектов: 3/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Название дефекта')).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', {name: 'Опора 2'}))
    await user.click(screen.getByRole('checkbox', {name: 'Опора 1'}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    expect(screen.queryByText(/Выбрано дефектов/)).not.toBeInTheDocument()
    expect(
        screen.getByRole('button', {name: 'Первый на опорной плите', pressed: false}),
    ).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', {name: 'Опора 1'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Первый на опорной плите'}))
    fireEvent.click(screen.getByRole('button', {name: 'Третий'}), {shiftKey: true})
    expect(screen.getByRole('checkbox', {name: 'Опора 1'})).not.toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'Опора 2'})).not.toBeChecked()
    await user.click(screen.getByRole('button', {name: 'Второй'}))
    expect(screen.getByRole('checkbox', {name: 'Опора 1'})).toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'Опора 2'})).toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'Активный дефект Второй'})).not.toBeChecked()
    expect(screen.getByText('Опора 2: вал не назначен').previousElementSibling).toHaveTextContent(
        '1',
    )
    expect(screen.getByText('Опора 1: вал не назначен').previousElementSibling).toHaveTextContent(
        '2',
    )
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalled())
    expect(save.mock.calls[0]?.[1].possible_defects).toEqual(
        expect.arrayContaining([
            expect.objectContaining({id: 'a', fulcrumIds: ['f2', 'f1'], is_active: true}),
            expect.objectContaining({id: 'b', fulcrumIds: ['f2', 'f1'], is_active: false}),
            expect.objectContaining({id: 'c', fulcrumIds: ['f2', 'f1'], is_active: true}),
        ]),
    )
    const saved = nestedItems(save.mock.calls[0]?.[1].possible_defects)
    expect(saved.find((item) => item.id === 'a')).not.toHaveProperty('block')
    router.dispose()
})

test('Ctrl добавляет и снимает отдельные дефекты', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const unit = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [{id: 'b', name: 'Блок'}],
        shafts: [],
        fulcrums: [],
        transmissions: [],
        possible_defects: [
            {id: 'a', block: 'b', name: 'Первый'},
            {id: 'b', block: 'b', name: 'Второй'},
            {id: 'c', block: 'b', name: 'Третий'},
        ],
    }
    const router = createMemoryRouter([{path: '/', element: <AggregateEditor original={unit} />}])
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    await userEvent.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await userEvent.click(screen.getByRole('button', {name: 'Первый'}))
    fireEvent.click(screen.getByRole('button', {name: 'Третий'}), {ctrlKey: true})
    expect(screen.getByText(/Выбрано дефектов: 2/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', {name: 'Третий'}), {ctrlKey: true})
    expect(screen.getByLabelText('Название дефекта')).toHaveValue('Первый')
    const name = screen.getByLabelText('Название дефекта')
    await userEvent.type(name, ' уточнённый')
    fireEvent.click(screen.getByRole('button', {name: 'Первый уточнённый'}), {ctrlKey: true})
    await userEvent.click(screen.getByRole('button', {name: 'Первый уточнённый'}))
    await userEvent.type(screen.getByLabelText('Название дефекта'), ' ещё')
    await userEvent.click(screen.getByRole('button', {name: 'Отмена дефекта'}))
    expect(screen.getByRole('button', {name: 'Первый уточнённый'})).toBeInTheDocument()
    router.dispose()
})

test('массовая проверка называет дефекты с неподтверждёнными правилами', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const warning = vi.spyOn(toast, 'warning').mockImplementation(() => '')
    const unit = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [{id: 'b', name: 'Блок'}],
        shafts: [],
        fulcrums: [
            {id: 'f1', block: 'b', number: '1'},
            {id: 'f2', block: 'b', number: '2'},
        ],
        transmissions: [],
        possible_defects: [
            {id: 'a', block: 'b', name: 'количество'},
            {id: 'b', block: 'b', name: 'Второй'},
        ],
    }
    const router = createMemoryRouter([{path: '/', element: <AggregateEditor original={unit} />}])
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    await userEvent.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await userEvent.click(screen.getByRole('button', {name: 'количество'}))
    fireEvent.click(screen.getByRole('button', {name: 'Второй'}), {ctrlKey: true})
    await userEvent.click(screen.getByRole('checkbox', {name: 'Опора 1'}))
    await userEvent.click(screen.getByRole('checkbox', {name: 'Опора 2'}))
    await userEvent.click(screen.getByRole('button', {name: 'Применить'}))
    await waitFor(() =>
        expect(
            warning.mock.calls.some(
                ([message]) =>
                    typeof message === 'string' &&
                    message.includes('«количество»') &&
                    message.includes('Второй'),
            ),
        ).toBe(true),
    )
    router.dispose()
})

test('при смене блока групповое выделение не восстанавливается', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const unit = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [
            {id: 'b', name: 'Блок 1'},
            {id: 'b2', name: 'Блок 2'},
        ],
        shafts: [],
        fulcrums: [],
        transmissions: [],
        possible_defects: [
            {id: 'a', block: 'b', name: 'Первый'},
            {id: 'b', block: 'b', name: 'Второй'},
        ],
    }
    const router = createMemoryRouter([{path: '/', element: <AggregateEditor original={unit} />}])
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    await userEvent.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await userEvent.click(screen.getByRole('button', {name: 'Первый'}))
    fireEvent.click(screen.getByRole('button', {name: 'Второй'}), {ctrlKey: true})
    expect(screen.getByText(/Выбрано дефектов: 2/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', {name: 'Блок 2'}))
    await userEvent.click(screen.getByRole('button', {name: 'Блок 1'}))
    expect(screen.queryByText(/Выбрано дефектов/)).not.toBeInTheDocument()
    router.dispose()
})
