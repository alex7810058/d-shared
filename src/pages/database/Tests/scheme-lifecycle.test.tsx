import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {diagnosisRepository} from '@/entities/diagnosis'
import {queryClient, queryKeys} from '@/shared/api'
import {DiagnosisScheme} from '@/widgets/home-diagnoses'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {AggregateEditor} from '../ui/AggregateEditor'

beforeEach(() => {
    vi.spyOn(toast, 'success').mockReturnValue('test')
    vi.spyOn(toast, 'error').mockReturnValue('test')
})

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    queryClient.clear()
})

test('после сохранения одной схемы показывает и кэширует другую схему с сервера', async () => {
    const initial: AggregateDraft = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [],
        shafts: [],
        fulcrums: [],
        transmissions: [],
    }
    const remoteImage = 'data:image/png;base64,Yg=='
    let images = {functional: '', cinematic: ''}
    vi.spyOn(schemeImagesApi, 'load').mockImplementation(async () => ({...images}))
    vi.spyOn(schemeImagesApi, 'save').mockImplementation(async (_, kind, value) => {
        images = {...images, [kind]: value}
    })
    vi.spyOn(aggregateDraftApi, 'save').mockImplementation(async (_, draft) => [draft])
    const router = createMemoryRouter(
        [{path: '/', element: <AggregateEditor original={initial} />}],
        {initialEntries: ['/']},
    )
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.upload(
        await screen.findByLabelText('Загрузить изображение'),
        new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'a.svg', {type: 'image/svg+xml'}),
    )
    await screen.findByAltText('Функциональная схема')
    images.cinematic = remoteImage
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(queryClient.getQueryData(queryKeys.equipment.schemeImages(12))).toEqual(images)
    await user.click(screen.getByRole('tab', {name: 'Кинематическая'}))
    expect(screen.getByAltText('Кинематическая схема')).toHaveAttribute('src', remoteImage)
    router.dispose()
})

test('общая запись недоступна, пока файл ожидает масштабирования', async () => {
    class LargeImage {
        naturalWidth = 1600
        naturalHeight = 900
        onload: (() => void) | null = null
        set src(_value: string) {
            this.onload?.()
        }
    }
    vi.stubGlobal('Image', LargeImage)
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const initial: AggregateDraft = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [],
        shafts: [],
        fulcrums: [],
        transmissions: [],
    }
    const router = createMemoryRouter(
        [{path: '/', element: <AggregateEditor original={initial} />}],
        {initialEntries: ['/?dbSchemeType=text']},
    )
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Добавить текст'}))
    await user.upload(
        await screen.findByLabelText('Загрузить изображение'),
        new File(['large'], 'large.png', {type: 'image/png'}),
    )
    await screen.findByRole('dialog', {name: 'Уменьшить изображение?'})
    expect(screen.getByRole('button', {name: 'Сохранить', hidden: true})).toBeDisabled()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    router.dispose()
})

test('фоновая загрузка схем во время записи не превращает их в несохранённые правки', async () => {
    vi.spyOn(diagnosisRepository, 'getLatest').mockResolvedValue(null)
    let finishLoad!: (value: {functional: string; cinematic: string}) => void
    let finishSave!: (value: unknown[]) => void
    vi.spyOn(schemeImagesApi, 'load').mockImplementation(
        () =>
            new Promise((resolve) => {
                finishLoad = resolve
            }),
    )
    const initial: AggregateDraft = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [{id: 'b', name: 'Блок'}],
        shafts: [],
        fulcrums: [],
        transmissions: [],
    }
    vi.spyOn(aggregateDraftApi, 'save').mockImplementation(
        async (_, draft) =>
            new Promise((resolve) => {
                finishSave = () => resolve([draft])
            }),
    )
    const router = createMemoryRouter(
        [{path: '/', element: <AggregateEditor original={initial} />}],
        {initialEntries: ['/']},
    )
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Название блока'), ' новый')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    finishLoad({functional: 'data:image/png;base64,YQ==', cinematic: ''})
    await screen.findByAltText('Функциональная схема')
    finishSave([])
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    router.dispose()
})

test('черновик схем отменяется, затем сохраняется и восстанавливается при повторном открытии', async () => {
    let stored: AggregateDraft = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [],
        shafts: [],
        fulcrums: [],
        transmissions: [],
    }
    queryClient.setQueryData(queryKeys.equipment.units, [stored])
    queryClient.setQueryData(queryKeys.home.aggregateScheme(12), {
        images: {functional: '', cinematic: ''},
        fulcrums: [],
        elements: [],
        texts: [],
    })
    let images = {functional: '', cinematic: ''}
    vi.spyOn(schemeImagesApi, 'load').mockImplementation(async () => ({...images}))
    vi.spyOn(schemeImagesApi, 'save').mockImplementation(async (_, kind, value) => {
        images = {...images, [kind]: value}
    })
    vi.spyOn(aggregateDraftApi, 'save').mockImplementation(async (_, draft) => {
        stored = structuredClone(draft)
        return [stored]
    })
    const open = () => {
        const router = createMemoryRouter(
            [{path: '/', element: <AggregateEditor original={stored} />}],
            {initialEntries: ['/?dbSchemeType=text']},
        )
        const rendered = render(
            <AppProviders>
                <RouterProvider router={router} />
            </AppProviders>,
        )
        return {router, ...rendered}
    }
    const user = userEvent.setup()
    const view = open()
    await user.upload(
        await screen.findByLabelText('Загрузить изображение'),
        new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'a.svg', {type: 'image/svg+xml'}),
    )
    await screen.findByAltText('Функциональная схема')
    await user.click(screen.getByRole('button', {name: 'Добавить текст'}))
    await user.type(screen.getByLabelText('Текст на схеме'), 'Черновик')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByAltText('Функциональная схема')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Черновик'})).not.toBeInTheDocument()
    await user.upload(
        screen.getByLabelText('Загрузить изображение'),
        new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'a.svg', {type: 'image/svg+xml'}),
    )
    await screen.findByAltText('Функциональная схема')
    await user.click(screen.getByRole('button', {name: 'Добавить текст'}))
    await user.type(screen.getByLabelText('Текст на схеме'), 'Фундамент{enter}Насос')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(stored.shafts.find((row) => row.id === '__fp__')?._texts).toEqual([
        expect.objectContaining({text: 'Фундамент\nНасос'}),
    ])
    view.unmount()
    view.router.dispose()
    const home = render(
        <AppProviders>
            <DiagnosisScheme uid={12} blocks={[]} />
        </AppProviders>,
    )
    const image = await screen.findByAltText('Функциональная схема')
    Object.defineProperties(image, {naturalWidth: {value: 100}, naturalHeight: {value: 100}})
    fireEvent.load(image)
    expect(screen.getByText(/^Фундамент\s*Насос$/)).toBeInTheDocument()
    home.unmount()
    queryClient.clear()
    const reopened = open()
    await waitFor(() => expect(screen.getByAltText('Функциональная схема')).toBeInTheDocument())
    expect(screen.getByRole('button', {name: /^Фундамент\s*Насос$/})).toBeInTheDocument()
    expect(screen.getByLabelText(/Текст на схеме Фундамент/)).toHaveValue('Фундамент\nНасос')
    reopened.router.dispose()
})

test('удаление схемы очищает её разметку и сохраняет другую схему', async () => {
    const placement = {
        functional: '(10%, 10%)(30%, 30%)',
        cinematic: '(40%, 40%)(60%, 60%)',
    }
    let stored: AggregateDraft = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [],
        fulcrums: [],
        transmissions: [],
        shafts: [
            {id: 'shaft', placement},
            {
                id: '__fp__',
                _fulcrum_placements: {
                    point: {
                        number: 1,
                        placement: {...placement, notes: {functional: {dx: 12, dy: 3}}},
                    },
                },
                _texts: [
                    {
                        id: 'only',
                        text: 'Только здесь',
                        placement: {functional: '(10%, 10%)(30%, 30%)'},
                    },
                    {
                        id: 'both',
                        text: 'Общая',
                        placement: {
                            functional: '(10%, 10%)(30%, 30%)',
                            cinematic: '(40%, 40%)(60%, 60%)',
                        },
                    },
                ],
            },
        ],
    }
    let images = {functional: 'data:image/png;base64,YQ==', cinematic: 'data:image/png;base64,YQ=='}
    vi.spyOn(schemeImagesApi, 'load').mockImplementation(async () => ({...images}))
    vi.spyOn(schemeImagesApi, 'save').mockImplementation(async (_, kind, value) => {
        images = {...images, [kind]: value}
    })
    vi.spyOn(aggregateDraftApi, 'save').mockImplementation(async (_, draft) => {
        stored = structuredClone(draft)
        return [stored]
    })
    const router = createMemoryRouter(
        [{path: '/', element: <AggregateEditor original={stored} />}],
        {initialEntries: ['/?dbSchemeType=text']},
    )
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await screen.findByAltText('Функциональная схема')
    await user.click(screen.getByRole('button', {name: 'Удалить изображение'}))
    expect(screen.queryByRole('button', {name: 'Только здесь'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.getByRole('button', {name: 'Только здесь'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Удалить изображение'}))
    await user.upload(
        screen.getByLabelText('Загрузить изображение'),
        new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'new.svg', {type: 'image/svg+xml'}),
    )
    await screen.findByAltText('Функциональная схема')
    expect(screen.queryByLabelText('Область текста Общая')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(stored.shafts.find((row) => row.id === '__fp__')?._texts).toEqual([
        {id: 'both', text: 'Общая', placement: {cinematic: '(40%, 40%)(60%, 60%)'}},
    ])
    expect(stored.shafts.find((row) => row.id === 'shaft')?.placement).toEqual({
        cinematic: placement.cinematic,
    })
    expect(stored.shafts.find((row) => row.id === '__fp__')?._fulcrum_placements).toEqual({
        point: {number: 1, placement: {cinematic: placement.cinematic, notes: {}}},
    })
    await user.click(screen.getByRole('tab', {name: 'Кинематическая'}))
    expect(screen.getByLabelText('Область текста Общая')).toBeInTheDocument()
    router.dispose()
})

test('разметка опоры сохраняется в общем черновике и восстанавливается после повторного открытия', async () => {
    let stored: AggregateDraft = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [{id: 'b', name: 'Блок'}],
        shafts: [{id: 's', block: 'b', number: '1'}],
        fulcrums: [{id: 'f', shaft: 's', block: 'b', number: '1', name: 'Опора'}],
        transmissions: [],
    }
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({
        functional: 'data:image/png;base64,YQ==',
        cinematic: '',
    })
    vi.spyOn(aggregateDraftApi, 'save').mockImplementation(async (_, draft) => {
        stored = structuredClone({
            ...draft,
            fulcrums: draft.fulcrums.map(({placement: _placement, ...item}) => item),
        })
        return [stored]
    })
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    })
    const open = () => {
        const router = createMemoryRouter(
            [{path: '/', element: <AggregateEditor original={stored} />}],
            {initialEntries: ['/?dbSchemeType=fulcrum&dbSchemeElement_fulcrum=f']},
        )
        return {
            router,
            ...render(
                <AppProviders>
                    <RouterProvider router={router} />
                </AppProviders>,
            ),
        }
    }
    const user = userEvent.setup()
    const view = open()
    const image = await screen.findByAltText('Функциональная схема')
    fireEvent.mouseDown(image, {clientX: 20, clientY: 20})
    fireEvent.mouseUp(window, {clientX: 100, clientY: 60})
    const note = screen.getByRole('button', {name: 'Выноска опоры 1'})
    fireEvent.mouseDown(note, {button: 0, clientX: 10, clientY: 10})
    fireEvent.mouseMove(window, {clientX: 30, clientY: 40})
    fireEvent.mouseUp(window)
    expect(note).toHaveStyle({left: 'calc(100% + 24px)', top: '28px'})
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    view.unmount()
    view.router.dispose()
    queryClient.clear()
    const reopened = open()
    await screen.findByAltText('Функциональная схема')
    expect(screen.getByLabelText('Область опоры 1. Опора 1')).toHaveStyle({
        left: '10%',
        top: '20%',
        width: '40%',
        height: '40%',
    })
    expect(screen.getByRole('button', {name: 'Выноска опоры 1'})).toHaveStyle({
        left: 'calc(100% + 24px)',
        top: '28px',
    })
    reopened.router.dispose()
    rect.mockRestore()
})
