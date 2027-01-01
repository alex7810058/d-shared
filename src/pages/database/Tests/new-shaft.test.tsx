import {render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {apiMethods, ApiResponseError, queryClient} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {loadStandardDraft} from '../api/standard-draft'
import {AggregateEditor} from '../ui/AggregateEditor'
import {editorTransport} from './fixtures/etalon-editor'
import {mockShaftApi, original} from './fixtures/middle-shaft'

vi.mock('@/features/catalog-tree', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/catalog-tree')>()),
    useElementCatalog: () => ({
        catalogs: [{id: 1, cid: 'BR', type: 'bearing'}],
        items: [{id: 9, catalog_id: 1, name: '6205', details: {kind: 'rolling'}}],
    }),
}))

const nodeId = 'unit:standard:20'
const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    routers.splice(0).forEach((router) => router.dispose())
})

function setup(standard: boolean, emptyBlock = false) {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    for (const kind of ['success', 'warning', 'error'] as const)
        vi.spyOn(toast, kind).mockReturnValue('test')
    const blocks = emptyBlock
        ? [...original.blocks, {id: 'empty', name: 'Пустой', first_shaft: '1', first_fulcrum: '1'}]
        : original.blocks
    const api = standard ? editorTransport() : mockShaftApi(false, {...original, blocks})
    if ('card' in api) {
        const {shafts, fulcrums, bearings, transmissions, possible_defects} = original
        Object.assign(api.card.snapshot.configuration, {shafts, fulcrums, bearings, transmissions})
        if (emptyBlock) Object.assign(api.card.snapshot.configuration, {blocks})
        api.card.snapshot.defects = possible_defects
    }
    const {request} = api
    const write = standard ? apiMethods.saveEtalon : apiMethods.update
    const transport = request.getMockImplementation()!
    let refuse = false
    request.mockImplementation((args, parse) => {
        if (refuse && args.method === write) throw new ApiResponseError('Состав не записан')
        return transport(args, parse)
    })
    const user = userEvent.setup()
    const click = (name: string) => user.click(screen.getByRole('button', {name}))
    const tab = (name: string) => user.click(screen.getByRole('tab', {name}))
    const open = async () => {
        const card = standard ? {nodeId, ...(await loadStandardDraft(nodeId))} : undefined
        const draft = card?.draft ?? aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12)
        const router = createMemoryRouter([
            {path: '/', element: <AggregateEditor original={draft} standard={card} />},
        ])
        routers.push(router)
        const {unmount} = render(
            <AppProviders>
                <RouterProvider router={router} />
            </AppProviders>,
        )
        await tab('Валы')
        return {draft, unmount}
    }
    const add = async () => {
        await click('Добавить вал')
        await tab('Опоры')
        const cards = screen.getAllByRole('region', {name: /^опоры fulcrum-/})
        expect(cards).toHaveLength(2)
        for (const card of cards) {
            const point = within(card)
            await user.click(point.getByRole('button', {name: 'Подшипники'}))
            await user.click(point.getByRole('button', {name: 'Добавить подшипник'}))
            await user.click(await screen.findByRole('combobox', {name: 'Название подшипника'}))
            await user.click(await screen.findByRole('option', {name: /6205/}))
            await click('Применить')
            expect(point.getByRole('button', {name: '6205'})).toBeVisible()
        }
    }
    return {
        user,
        tab,
        click,
        open,
        add,
        request,
        write,
        refuse: (value: boolean) => {
            refuse = value
        },
    }
}

for (const standard of [false, true]) {
    const title = standard ? 'R13' : 'Рабочая машина'

    test.each([
        [1, 2, 5],
        [2, 1, 5],
        [1, 2, 9],
        [2, 1, 9],
    ])(
        title + ' — отмена двух добавлений валов в порядке %i, %i с номером %i',
        async (first, second, assigned) => {
            const {user, tab, click, open} = setup(standard)
            await open()
            for (const [shaft, oldNumber, newNumber] of [
                [4, 3, 5],
                [5, assigned, assigned === 9 ? 10 : 7],
            ]) {
                if (oldNumber === 9) {
                    await tab('Опоры')
                    const input = screen.getAllByLabelText(/^Номер опоры fulcrum-/)[0]!
                    await user.clear(input)
                    await user.type(input, '9')
                    await tab('Валы')
                }
                await click('Добавить вал')
                await tab('Опоры')
                if (shaft === 4) await click('Редактировать опору f2')
                await user.click(screen.getByRole('combobox', {name: 'Вал опоры f2'}))
                await user.click(screen.getByRole('option', {name: 'Вал ' + shaft}))
                await tab('Дефекты')
                if (shaft === 4) await click('Перекос')
                for (const id of [oldNumber, newNumber])
                    await user.click(screen.getByRole('checkbox', {name: 'Опора ' + id}))
                await tab('Валы')
            }
            for (const id of [first, second]) await click('Отменить правки вала sh' + id)
            await tab('Опоры')
            expect(screen.getByRole('combobox', {name: 'Вал опоры f2'})).toHaveTextContent('Вал 2')
            await tab('Дефекты')
            expect(screen.getByRole('checkbox', {name: 'Опора 3'})).toBeChecked()
            expect(screen.getByRole('button', {name: 'Перекос'})).toBeVisible()
            expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        },
    )

    test.each([
        [0, 1, 5],
        [1, 0, 5],
        [0, 1, 9],
        [1, 0, 9],
    ])(
        title + ' — отмена двух добавлений опор в порядке %i, %i с номером %i',
        async (first, second, assigned) => {
            const {user, tab, click, open} = setup(standard)
            await open()
            await tab('Опоры')
            for (const [oldNumber, newNumber] of [
                [3, 5],
                [assigned, 6],
            ]) {
                if (oldNumber === 9) {
                    const input = screen.getByLabelText(/^Номер опоры fulcrum-/)
                    await user.clear(input)
                    await user.type(input, '9')
                }
                await click('Добавить опору')
                await tab('Дефекты')
                if (oldNumber === 3) await click('Перекос')
                for (const id of [oldNumber, newNumber])
                    await user.click(screen.getByRole('checkbox', {name: 'Опора ' + id}))
                await tab('Опоры')
            }
            const buttons = screen.getAllByRole('button', {name: 'Отменить правки опоры'})
            await user.click(buttons[first]!)
            await user.click(buttons[second]!)
            await tab('Дефекты')
            expect(screen.getByRole('checkbox', {name: 'Опора 3'})).toBeChecked()
            expect(screen.queryByRole('button', {name: 'Перекос'})).toBeVisible()
            expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        },
    )

    test(title + ' — отмена отдельной новой опоры не удаляет назначенный дефект', async () => {
        const {user, tab, click, open, request, write} = setup(standard)
        await open()
        await tab('Опоры')
        await click('Добавить опору')
        await tab('Дефекты')
        await click('Износ')
        await user.click(screen.getByRole('checkbox', {name: 'Опора 5'}))
        await tab('Опоры')
        await click('Отменить правки опоры')
        await tab('Дефекты')
        expect(screen.getByRole('button', {name: 'Износ'})).toBeVisible()
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        expect(request.mock.calls.some(([args]) => args.method === write)).toBe(false)
    })

    test(title + ' — отмена вала восстанавливает вторую из трёх опор назначения', async () => {
        const {user, tab, click, open} = setup(standard)
        await open()
        await click('Добавить вал')
        await tab('Дефекты')
        await click('Износ')
        for (const n of [2, 5]) await user.click(screen.getByRole('checkbox', {name: 'Опора ' + n}))
        await tab('Валы')
        await click('Отменить правки вала sh1')
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        await tab('Дефекты')
        expect(screen.getByRole('checkbox', {name: 'Опора 2'})).toBeChecked()
    })

    test(title + ' — отмена первого вала возвращает начала нумерации пустого блока', async () => {
        const {click, open} = setup(standard, true)
        await open()
        await click('Пустой')
        await click('Добавить вал')
        await click('Отменить правки вала sh1')
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    })

    test.each([false, true])(
        title + ' — отмена вала с якорем сохраняет ручную правку типа блока (после якоря %s)',
        async (after) => {
            const {user, tab, click, open} = setup(standard)
            const choose = async (name: string, option: string) => {
                await user.click(screen.getByRole('combobox', {name}))
                await user.click(screen.getByRole('option', {name: option}))
            }
            await open()
            await click('Добавить вал')
            await tab('Общие')
            if (!after) await choose('Тип блока', 'Двигатель асинхронный')
            await tab('Валы')
            await click('Довески')
            await click('Добавить довесок')
            await choose('Тип довеска', 'Якорь')
            await choose('Тип двигателя', 'Двигатель синхронный')
            await click('Применить')
            await tab('Общие')
            const type = () => screen.getByRole('combobox', {name: 'Тип блока'})
            expect(type()).toHaveTextContent('Двигатель синхронный')
            if (after) await choose('Тип блока', 'Двигатель асинхронный')
            await tab('Валы')
            await click('Отменить правки вала sh1')
            await tab('Общие')
            expect(type()).toHaveTextContent('Двигатель асинхронный')
        },
    )

    test(
        title + ' — отмена нового вала возвращает прежнюю опору и убирает обе новые с подшипниками',
        async () => {
            const {user, tab, click, open, add, request, write} = setup(standard)
            const {draft, unmount} = await open()
            await add()
            await click('Редактировать опору f2')
            await user.click(screen.getByRole('combobox', {name: 'Вал опоры f2'}))
            await user.click(await screen.findByRole('option', {name: 'Вал 4'}))
            const point = screen.getAllByRole('combobox', {name: /^Вал опоры fulcrum-/})[0]!
            await user.click(point)
            await user.click(await screen.findByRole('option', {name: 'Без вала'}))
            await tab('Валы')
            await click('Отменить правки вала sh1')
            expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
            await tab('Опоры')
            expect(screen.getByRole('combobox', {name: 'Вал опоры f2'})).toHaveTextContent('Вал 2')
            expect(screen.queryAllByRole('region', {name: /^опоры fulcrum-/})).toHaveLength(0)
            expect(request.mock.calls.some(([args]) => args.method === write)).toBe(false)
            unmount()
            queryClient.clear()
            expect((await open()).draft).toEqual(draft)
        },
    )

    test(title + ' — отказ, отмена и повторная запись двух новых опор с подшипниками', async () => {
        const {user, tab, click, open, add, request, write, refuse} = setup(standard)
        const {draft, unmount} = await open()
        await add()
        refuse(true)
        await click('Сохранить')
        await waitFor(() => expect(toast.error).toHaveBeenCalled())
        expect(request.mock.calls.some(([args]) => args.method === write)).toBe(true)
        expect(screen.getAllByRole('button', {name: '6205'})).toHaveLength(2)
        await tab('Валы')
        await click('Отменить правки вала sh1')
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        await add()
        refuse(false)
        await click('Сохранить')
        await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
        for (const card of screen.getAllByRole('region', {name: /^опоры fulcrum-/})) {
            await user.click(within(card).getByRole('button', {name: 'Отменить правки опоры'}))
        }
        expect(screen.getAllByRole('region', {name: /^опоры fulcrum-/})).toHaveLength(2)
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        await tab('Валы')
        await click('Отменить правки вала sh1')
        expect(screen.getByRole('button', {name: 'Редактировать вал sh1'})).toBeVisible()
        unmount()
        queryClient.clear()
        const {draft: saved} = await open()
        expect(saved.shafts).toEqual(expect.arrayContaining(draft.shafts))
        expect(saved.transmissions).toEqual(draft.transmissions)
        expect(saved.possible_defects).toEqual(draft.possible_defects)
        expect(saved.fulcrums.slice(0, 4)).toEqual(draft.fulcrums)
        expect(Array.isArray(saved.bearings) && saved.bearings.slice(0, 4)).toEqual(draft.bearings)
        const points = saved.fulcrums.filter((row) => row.shaft === 'sh1')
        expect(points.map((row) => Number(row.number))).toEqual([5, 6])
        expect(saved.bearings).toHaveLength(6)
        for (const point of points)
            expect(saved.bearings).toContainEqual(
                expect.objectContaining({fulcrum: point.id, catalogItemId: 9}),
            )
    })
}
