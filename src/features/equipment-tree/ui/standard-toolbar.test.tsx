import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {ApiResponseError, apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {etalonFixture} from '../api/Tests/__fixtures__/etalon'
import {StandardToolbar} from './StandardToolbar'

afterEach(() => vi.restoreAllMocks())

test('удаление эталона недоступно при защищённом черновике', () => {
    render(
        <QueryClientProvider client={new QueryClient()}>
            <StandardToolbar
                protectedDraft
                selected={{
                    id: 'unit:standard:20',
                    sourceId: '20',
                    revision: 1,
                    kind: 'unit',
                    name: 'Эталон',
                    parentId: 'placement:standard:10',
                    order: 0,
                }}
            />
        </QueryClientProvider>,
    )
    expect(screen.getByRole('button', {name: 'Удалить эталон'})).toBeDisabled()
})

test('корневая папка создаётся с верхней панели', async () => {
    const onCreate = vi.fn<(id: string) => void>()
    const user = userEvent.setup()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === 'catalog') return parse([{id: 7, type: 'unit_template'}])
        return parse({id: 11, ...(args.data as object)})
    })
    render(
        <QueryClientProvider client={new QueryClient()}>
            <StandardToolbar selected={null} onCreate={onCreate} />
        </QueryClientProvider>,
    )
    expect(screen.getByRole('button', {name: 'Создать подпапку'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Создать эталон'})).toBeEnabled()
    await user.click(screen.getByRole('button', {name: 'Создать папку'}))
    await user.type(screen.getByLabelText('Название папки'), 'Насосы')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await vi.waitFor(() => expect(onCreate).toHaveBeenCalledWith('placement:standard:11'))
    await vi.waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                iface: 'catalog_category',
                method: 'create',
                data: {catalog_id: 7, parent_id: null, name: 'Насосы'},
            }),
            expect.any(Function),
        ),
    )
})

test('создание подпапки доступно для выбранной папки', async () => {
    const user = userEvent.setup()
    render(
        <QueryClientProvider client={new QueryClient()}>
            <StandardToolbar
                selected={{
                    id: 'placement:standard:10',
                    sourceId: '10',
                    kind: 'placement',
                    name: 'Папка',
                    parentId: null,
                    order: 0,
                }}
            />
        </QueryClientProvider>,
    )
    await user.click(screen.getByRole('button', {name: 'Создать подпапку'}))
    expect(screen.getByRole('dialog', {name: 'Создать подпапку'})).toBeInTheDocument()
})

test('панель эталонов открывает создание эталона и не содержит карандаша', async () => {
    const user = userEvent.setup()
    render(
        <QueryClientProvider client={new QueryClient()}>
            <StandardToolbar
                selected={{
                    id: 'placement:standard:10',
                    sourceId: '10',
                    kind: 'placement',
                    name: 'Папка',
                    parentId: null,
                    order: 0,
                }}
            />
        </QueryClientProvider>,
    )
    expect(screen.queryByRole('button', {name: /редактировать/i})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Создать эталон'}))
    expect(screen.getByRole('dialog', {name: 'Создать эталон'})).toBeInTheDocument()
    expect(screen.getByLabelText('Идентификатор')).toHaveValue('???')
})

test('создаёт пустой эталон в корне по одному полю и повторно читает его без записи машины', async () => {
    const user = userEvent.setup()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse({
            ...etalonFixture({name: 'Насос'}),
            parentCategoryId: null,
            databaseWritePerformed: args.method === apiMethods.createEmptyEtalon,
        }),
    )
    render(
        <QueryClientProvider client={new QueryClient()}>
            <StandardToolbar selected={null} />
        </QueryClientProvider>,
    )
    await user.click(screen.getByRole('button', {name: 'Создать эталон'}))
    await user.type(screen.getByLabelText('Название'), 'Насос')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(request.mock.calls.map(([r]) => r)).toEqual([
        {
            iface: apiIfaces.unit,
            method: apiMethods.createEmptyEtalon,
            data: {templateName: 'Насос', parentCategoryId: null, properties: {name: 'Насос'}},
        },
        {iface: apiIfaces.unit, method: apiMethods.getEtalon, data: {etalonId: 20}},
    ])
})
test('двойная отправка и потеря ответа оставляют ввод без повторной записи', async () => {
    const user = userEvent.setup()
    const request = vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('offline'))
    render(
        <QueryClientProvider client={new QueryClient()}>
            <StandardToolbar selected={null} />
        </QueryClientProvider>,
    )
    await user.click(screen.getByRole('button', {name: 'Создать эталон'}))
    await user.type(screen.getByLabelText('Название'), 'Насос')
    const form = screen.getByLabelText('Название').closest('form')!
    await act(async () => {
        fireEvent.submit(form)
        fireEvent.submit(form)
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось подтвердить создание')
    expect(screen.getByLabelText('Название')).toHaveValue('Насос')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await act(async () => {
        fireEvent.submit(form)
    })
    expect(request.mock.calls.map(([r]) => r.method)).toEqual([apiMethods.createEmptyEtalon])
})

test.each(['отказ чтения', 'расхождение свойств'])(
    'после создания и сбоя сверки (%s) сохраняет ввод без второй записи',
    async (reason) => {
        const user = userEvent.setup()
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
            if (args.method === apiMethods.createEmptyEtalon)
                return parse({
                    ...etalonFixture({unitid: 'PUMP'}),
                    databaseWritePerformed: true,
                    parentCategoryId: null,
                })
            if (reason === 'отказ чтения') throw new ApiResponseError('Нет данных')
            return parse({...etalonFixture(), parentCategoryId: null})
        })
        render(
            <QueryClientProvider client={new QueryClient()}>
                <StandardToolbar selected={null} />
            </QueryClientProvider>,
        )
        await user.click(screen.getByRole('button', {name: 'Создать эталон'}))
        await user.type(screen.getByLabelText('Название'), 'Насос')
        await user.clear(screen.getByLabelText('Идентификатор'))
        await user.type(screen.getByLabelText('Идентификатор'), 'PUMP')
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Не удалось подтвердить создание',
        )
        expect(screen.getByLabelText('Идентификатор')).toHaveValue('PUMP')
        const submit = screen.getByRole('button', {name: 'Сохранить'})
        expect(submit).toBeDisabled()
        await user.click(submit)
        expect(request.mock.calls.map(([r]) => r.method)).toEqual([
            apiMethods.createEmptyEtalon,
            apiMethods.getEtalon,
        ])
    },
)

test('при совпадении имени подсвечивает название эталона и оставляет ввод для исправления', async () => {
    const user = userEvent.setup()
    vi.spyOn(diezApi, 'request').mockRejectedValue(
        new ApiResponseError('ETALON_R15_DUPLICATE_TEMPLATE_NAME: 20'),
    )
    render(
        <QueryClientProvider client={new QueryClient()}>
            <StandardToolbar selected={null} />
        </QueryClientProvider>,
    )
    await user.click(screen.getByRole('button', {name: 'Создать эталон'}))
    const name = screen.getByLabelText('Название')
    await user.type(name, 'Насос')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('alert')).toHaveTextContent(
        'Эталон с таким названием уже существует.',
    )
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveValue('Насос')
})
