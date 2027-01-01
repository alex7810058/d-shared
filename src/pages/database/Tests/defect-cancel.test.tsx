import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {diezApi, queryClient, queryKeys} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {AggregateEditor} from '../ui/AggregateEditor'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

test('дефект с опорами двух блоков отображается только в назначенном блоке', async () => {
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
        fulcrums: [
            {id: 'f1', block: 'b'},
            {id: 'f2', block: 'b2'},
        ],
        transmissions: [],
        possible_defects: [{id: 'd', block: 'b', name: 'Общий дефект', fulcrums: ['f1', 'f2']}],
    }
    const router = createMemoryRouter([{path: '/', element: <AggregateEditor original={unit} />}])
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    expect(screen.getByRole('button', {name: 'Общий дефект'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Блок 2'}))
    expect(screen.queryByRole('button', {name: 'Общий дефект'})).not.toBeInTheDocument()
    router.dispose()
})

test.each([
    {role: 'button', name: 'Другой дефект', expectedName: 'Другой дефект'},
    {role: 'tab', name: 'Опоры', expectedName: null},
    {role: 'button', name: 'Блок 2', expectedName: null},
])(
    'предупреждает о числе опор после перехода через «$name»',
    async ({role, name, expectedName}) => {
        vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
        let resolveRule!: (value: unknown) => void
        const rule = new Promise<unknown>((resolve) => {
            resolveRule = resolve
        })
        vi.spyOn(diezApi, 'request').mockImplementation(async (_args, parse) => parse(await rule))
        const warning = vi.spyOn(toast, 'warning').mockImplementation(() => '')
        const save = vi
            .spyOn(aggregateDraftApi, 'save')
            .mockImplementation(async (_base, draft) => [draft])
        const unit = {
            id: 12,
            name: 'Насос',
            deleted_at: null,
            blocks: [
                {id: 'b', name: 'Блок', first_shaft: '1', first_fulcrum: '1'},
                {id: 'b2', name: 'Блок 2', first_shaft: '2', first_fulcrum: '3'},
            ],
            shafts: [{id: 's', block: 'b', number: '1'}],
            fulcrums: [
                {id: 'f1', block: 'b', number: '1'},
                {id: 'f2', block: 'b', number: '2'},
            ],
            transmissions: [],
            possible_defects: [
                {id: 'd', block: 'b', name: 'Износ', diag_state_id: 42, fulcrums: ['f1']},
                {id: 'd2', block: 'b', name: 'Другой дефект', fulcrums: ['f1']},
            ],
        }
        queryClient.setQueryData(queryKeys.equipment.units, [
            unit,
            {id: 99, name: 'Другой агрегат'},
        ])
        const router = createMemoryRouter([
            {path: '/', element: <AggregateEditor original={unit} />},
        ])
        render(
            <AppProviders>
                <RouterProvider router={router} />
            </AppProviders>,
        )
        const user = userEvent.setup()
        await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
        await user.click(screen.getByRole('button', {name: 'Износ'}))
        if (name === 'Другой дефект') {
            await user.type(screen.getByLabelText('Название дефекта'), ' тест')
        }
        await user.click(screen.getByRole(role, {name}))

        try {
            const field = screen.queryByRole<HTMLTextAreaElement>('textbox', {
                name: 'Название дефекта',
            })
            expect(field?.value ?? null).toBe(expectedName)
        } finally {
            resolveRule({
                contractVersion: 1,
                catalogItemId: 42,
                catalogCard: {id: 42},
                linkOrigin: 'legacy-single',
                shaParityVerified: true,
                sourceIds: [20],
                rules: [
                    {
                        sourceId: 20,
                        name: 'Износ',
                        associations: [
                            {locators: [{logicalFulcrumIndex: 0}, {logicalFulcrumIndex: 1}]},
                        ],
                    },
                ],
            })
        }
        await vi.waitFor(() =>
            expect(warning).toHaveBeenCalledWith(
                expect.stringMatching(/^Для дефекта «Износ.*» нужно 2 опоры, выбрано 1\.$/),
            ),
        )
        if (name !== 'Другой дефект') {
            router.dispose()
            return
        }
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1))
        expect(save.mock.calls[0]?.[1].possible_defects).toEqual(
            expect.arrayContaining([
                expect.objectContaining({name: 'Износ тест', fulcrumIds: ['f1']}),
            ]),
        )
        await vi.waitFor(() =>
            expect(queryClient.getQueryData(queryKeys.equipment.units)).toEqual([
                expect.objectContaining({id: 12}),
                {id: 99, name: 'Другой агрегат'},
            ]),
        )
        router.dispose()
    },
)

test('отмена возвращает название и опоры выбранного дефекта', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const unit = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [{id: 'b', name: 'Блок', first_shaft: '1', first_fulcrum: '1'}],
        shafts: [{id: 's', block: 'b', number: '1'}],
        fulcrums: [
            {id: 'f1', block: 'b', number: '1'},
            {id: 'f2', block: 'b', number: '2'},
        ],
        transmissions: [],
        possible_defects: [
            {
                id: 'd',
                block: 'b',
                name: 'Износ',
                diag_state_id: 10,
                fulcrums: ['f1'],
                number: '1',
                is_active: true,
            },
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
    await user.click(screen.getByRole('button', {name: 'Износ'}))
    await user.clear(screen.getByLabelText('Название дефекта'))
    await user.type(screen.getByLabelText('Название дефекта'), 'Новое')
    await user.click(screen.getByRole('checkbox', {name: 'Опора 2'}))
    await user.click(screen.getByRole('button', {name: 'Отмена дефекта'}))
    await user.click(screen.getByRole('button', {name: 'Износ'}))
    expect(screen.getByLabelText('Название дефекта')).toHaveValue('Износ')
    expect(screen.getByRole('checkbox', {name: 'Опора 1'})).toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'Опора 2'})).not.toBeChecked()
    router.dispose()
})

test('отмена возвращает исходный дефект после переключения блока', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const unit = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [
            {id: 'b', name: 'Блок'},
            {id: 'b2', name: 'Блок 2'},
        ],
        shafts: [],
        fulcrums: [{id: 'f1', block: 'b', number: '1'}],
        transmissions: [],
        possible_defects: [
            {id: 'd', block: 'b', name: 'Износ', diag_state_id: 10, fulcrums: ['f1']},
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
    await user.click(screen.getByRole('button', {name: 'Износ'}))
    await user.clear(screen.getByLabelText('Название дефекта'))
    await user.type(screen.getByLabelText('Название дефекта'), 'Новое')
    await user.click(screen.getByRole('button', {name: 'Блок 2'}))
    await user.click(screen.getByRole('button', {name: /^Блок$/}))
    await user.click(screen.getByRole('button', {name: 'Отмена дефекта'}))
    expect(screen.getByRole('button', {name: 'Износ'})).toBeInTheDocument()
    router.dispose()
})

test('недоступное правило вызывает предупреждение после перехода на другой дефект', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    vi.spyOn(diezApi, 'request').mockRejectedValue(Error('DIAG_DEFECT_CATALOG_BINDING_UNVERIFIED'))
    const warning = vi.spyOn(toast, 'warning').mockImplementation(() => '')
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockImplementation(async (_base, draft) => [draft])
    const unit = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [{id: 'b', name: 'Блок'}],
        shafts: [],
        fulcrums: [{id: 'f1', block: 'b', number: '1'}],
        transmissions: [],
        possible_defects: [
            {id: 'd1', block: 'b', name: 'Первый', diag_state_id: 10, fulcrums: ['f1']},
            {id: 'd2', block: 'b', name: 'Второй', diag_state_id: 11, fulcrums: ['f1']},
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
    await user.click(screen.getByRole('button', {name: 'Первый'}))
    await user.click(screen.getByRole('button', {name: 'Второй'}))
    await vi.waitFor(() => expect(screen.getByLabelText('Название дефекта')).toHaveValue('Второй'))
    await vi.waitFor(() =>
        expect(warning).toHaveBeenCalledWith('Не удалось проверить количество опор.'),
    )
    warning.mockClear()
    await user.type(screen.getByLabelText('Название дефекта'), ' изменён')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await vi.waitFor(() => expect(save).toHaveBeenCalled())
    expect(warning).not.toHaveBeenCalled()
    router.dispose()
})
