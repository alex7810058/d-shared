import {QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi} from '@/entities/aggregate'
import {apiMethods, queryClient} from '@/shared/api'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {AggregateEditor} from '../ui/AggregateEditor'
import {mockShaftApi, original} from './fixtures/middle-shaft'
import {removalPreview} from './fixtures/shaft-removal'

const detached = ['t1', 't2'].map((id) => ({id, block: 'b', master: '', slave: ''}))
async function readUnit() {
    return aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12)
}

const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    routers.splice(0).forEach((router) => router.dispose())
})

function setup(refuse = false, initial: AggregateDraft = original) {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    for (const kind of ['success', 'warning', 'error'] as const)
        vi.spyOn(toast, kind).mockReturnValue('test')
    const api = mockShaftApi(refuse, initial)
    const user = userEvent.setup()
    async function open() {
        const unit = await readUnit()
        const router = createMemoryRouter([
            {path: '/', element: <AggregateEditor original={unit} />},
        ])
        routers.push(router)
        const {unmount} = render(
            <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
            </QueryClientProvider>,
        )
        await user.click(screen.getByRole('tab', {name: 'Валы'}))
        return {unit, unmount}
    }
    const click = (name: string) => user.click(screen.getByRole('button', {name}))
    const remove = async () => {
        await click('Удалить вал s2')
        await click('Удалить')
        expect(screen.getAllByRole('button', {name: /Редактировать вал/})).toHaveLength(2)
        expect(screen.getByRole('button', {name: 'Редактировать вал s1'})).toBeVisible()
        expect(screen.getByRole('button', {name: 'Редактировать вал s3'})).toBeVisible()
        expect(screen.queryByText(/Ведомые валы/)).toBeNull()
        expect(toast.warning).toHaveBeenCalledWith('Проверьте правила расчёта дефектов')
    }
    const checkPoints = async (numbers: number[]) => {
        await user.click(screen.getByRole('tab', {name: 'Опоры'}))
        expect(screen.getAllByRole('button', {name: /Редактировать опору/})).toHaveLength(
            numbers.length,
        )
        for (const n of numbers) {
            await click('Редактировать опору f' + n)
            const card = within(screen.getByRole('region', {name: 'опоры f' + n}))
            await user.click(card.getByRole('button', {name: 'Подшипники'}))
            expect(card.getByRole('button', {name: '620' + n})).toBeVisible()
        }
    }
    const tab = (name: string) => user.click(screen.getByRole('tab', {name}))
    return {open, click, tab, remove, checkPoints, ...api}
}

test('предпросмотр сообщает об удалении ДС, маршруты и история не мешают записи', async () => {
    const {open, click, request, checkPoints} = setup(false, {
        ...original,
        shafts: [
            ...original.shafts,
            {
                id: '__fp__',
                _fulcrum_placements: {
                    f2: {number: 2},
                    f3: {number: 3, placement: {functional: '(10%, 10%)(30%, 30%)'}},
                },
            },
        ],
    })
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (args.method !== apiMethods.previewShaftRemoval) return transport(args, parse)
        expect(args.data).toEqual({id: 12, shaftIds: ['s2'], fulcrumIds: ['f2', 'f3']})
        const preview = removalPreview(12, 2, args.data)
        return Promise.resolve(
            parse({
                ...preview,
                dependencies: {...preview.dependencies, measureRouteItems: 1, diagnosisHistory: 1},
            }),
        )
    })
    await open()
    await click('Удалить вал s2')
    const dialog = screen.getByRole('dialog', {name: 'Удаление вала'})
    await waitFor(() => expect(dialog).toHaveTextContent('Измерительный маршрут — 1'))
    expect(dialog).toHaveTextContent('Удалятся рабочие ДС этого блока (2) — Износ, Перекос')
    expect(dialog).toHaveTextContent('Измерения и диагнозы останутся в архиве.')
    expect(dialog).toHaveTextContent('Опоры № 2, 3')
    expect(dialog).toHaveTextContent('Со схемы исчезнут метки опор (1)')
    expect(dialog).toHaveTextContent('Подшипников к удалению — 2')
    await click('Удалить')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(
        request.mock.calls.filter(([args]) => args.method === apiMethods.previewShaftRemoval),
    ).toHaveLength(2)
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(true)
    await checkPoints([1, 4])
})

test('отказ записи сохраняет черновик, общая отмена возвращает цепочку и подшипники', async () => {
    const {open, click, tab, remove, checkPoints, request} = setup(true)
    await open()
    await click('Удалить вал s2')
    await click('Отмена удаления')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await remove()
    await click('Сохранить')
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
            'Сервер отклонил удаление опор. В базе осталась прежняя конфигурация. Вернитесь в редактор агрегата, чтобы исправить или отменить правки.',
        ),
    )
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    expect(screen.queryByRole('button', {name: 'Редактировать вал s2'})).toBeNull()
    await checkPoints([1, 4])
    await click('Отмена')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await tab('Валы')
    expect(screen.getByText('Ведомые валы: Вал 2')).toBeVisible()
    expect(screen.getByText('Ведомые валы: Вал 3')).toBeVisible()
    await checkPoints([1, 2, 3, 4])
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.updateProperties)).toBe(
        false,
    )
})

test('после записи и нового чтения остаются соседние валы с опорами и подшипниками', async () => {
    const {open, click, remove, checkPoints, master, request} = setup()
    const editor = await open()
    await remove()
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    editor.unmount()
    queryClient.clear()
    const {unit} = await open()
    expect(master()).toBe(1)
    expect(
        request.mock.calls.find(([args]) => args.method === apiMethods.update)?.[0].data,
    ).toMatchObject({
        shaftRemoval: {
            shaftIds: ['s2'],
            fulcrumIds: ['f2', 'f3'],
            expectedSnapshot: 'b'.repeat(64),
        },
    })
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.updateProperties)).toBe(
        false,
    )
    expect(unit.shafts).toEqual([
        original.shafts[0],
        {id: 's3', number: '3', block: 'b', drivingShaft: null, transmission: null},
    ])
    expect(unit.fulcrums).toEqual([original.fulcrums[0], original.fulcrums[3]])
    expect(unit.bearings).toEqual([original.bearings[0], {id: 'p4', name: '6204', fulcrum: 'f4'}])
    expect(unit.transmissions).toEqual(detached)
    expect(unit.possible_defects).toEqual([])
    await checkPoints([1, 4])
})

test('отмена в перенесённой опоре не возвращает ссылку на удалённый вал', async () => {
    const {open, click, tab, remove} = setup()
    await open()
    await tab('Опоры')
    await click('Редактировать опору f2')
    await userEvent.click(screen.getByRole('combobox', {name: 'Вал опоры f2'}))
    await userEvent.click(await screen.findByRole('option', {name: 'Вал 1'}))
    await tab('Валы')
    await remove()
    await tab('Опоры')
    await click('Отменить правки опоры')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const unit = await readUnit()
    expect(unit.fulcrums.find((row) => row.id === 'f2')).toMatchObject({shaft: 's1'})
    expect(unit.bearings).toContainEqual(original.bearings[1])
})

test('отмена в открытых карточках не возвращает ссылки на удалённый вал и его опоры', async () => {
    const {open, click, tab} = setup()
    await open()
    await click('Редактировать вал s3')
    await tab('Передачи')
    await userEvent.click(
        within(screen.getByRole('region', {name: 'передачи t1'})).getByRole('button', {
            name: 'Редактировать передачу Передача',
        }),
    )
    await tab('Дефекты')
    await click('Износ')
    await tab('Валы')
    await click('Удалить вал s2')
    await click('Удалить')
    await click('Отменить правки вала s3')
    await tab('Передачи')
    await click('Отменить правки передачи')
    await tab('Дефекты')
    expect(screen.queryByRole('button', {name: 'Отмена дефекта'})).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Износ'})).not.toBeInTheDocument()
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const unit = await readUnit()
    expect.soft(unit.shafts[1]).toMatchObject({drivingShaft: null, transmission: null})
    expect.soft(unit.transmissions).toEqual(detached)
    expect(unit.possible_defects).toEqual([])
})
