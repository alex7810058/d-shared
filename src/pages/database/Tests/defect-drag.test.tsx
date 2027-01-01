import {fireEvent, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {queryClient} from '@/shared/api'

import {AggregateEditor} from '../ui/AggregateEditor'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

test('перетаскивание меняет порядок дефектов блока', async () => {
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
        ],
    }
    const router = createMemoryRouter([{path: '/', element: <AggregateEditor original={unit} />}])
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    await userEvent.click(screen.getByRole('tab', {name: 'Дефекты'}))
    const handle = screen.getByRole('button', {name: 'Переместить дефект Второй'})
    const target = screen.getByRole('button', {name: 'Переместить дефект Первый'}).parentElement!
    fireEvent.dragStart(handle, {dataTransfer: {effectAllowed: '', setData() {}}})
    fireEvent.dragOver(target, {clientY: -1, dataTransfer: {dropEffect: ''}})
    fireEvent.drop(target, {clientY: -1})
    expect(
        screen
            .getAllByRole('button', {name: /Переместить дефект/})
            .map((x) => x.getAttribute('aria-label')),
    ).toEqual(['Переместить дефект Второй', 'Переместить дефект Первый'])
    router.dispose()
})
