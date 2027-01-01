import {QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi} from '@/entities/aggregate'
import {apiMethods, queryClient, queryKeys} from '@/shared/api'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {AggregateEditor} from '../ui/AggregateEditor'
import {mockShaftApi} from './fixtures/middle-shaft'
import {workingPropertiesUnit as unit} from './fixtures/working-properties'

const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    routers.splice(0).forEach((router) => router.dispose())
    vi.restoreAllMocks()
    queryClient.clear()
})

const field = (name: string) => screen.getByLabelText(name)
const fill = (name: string, value: string) => fireEvent.change(field(name), {target: {value}})
const button = (name: string) => screen.getByRole('button', {name})
const combo = (name: string) => screen.getByRole('combobox', {name})
function setup(refuse = false, initial: AggregateDraft = unit) {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    for (const kind of ['success', 'error'] as const) vi.spyOn(toast, kind).mockReturnValue('test')
    const {request, master} = mockShaftApi(refuse ? 'Сервер отклонил запись' : false, initial)
    const user = userEvent.setup()
    const click = (name: string) => user.click(button(name))
    const tab = (name: string) => user.click(screen.getByRole('tab', {name}))
    const choose = async (name: string, value: string) => {
        await user.click(combo(name))
        await user.click(screen.getByRole('option', {name: value}))
    }
    const read = async () => aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12)
    async function open() {
        const original = await read()
        const router = createMemoryRouter(
            [{path: '/', element: <AggregateEditor original={original} />}],
            {initialEntries: ['/?dbBlock=b']},
        )
        routers.push(router)
        return render(
            <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
            </QueryClientProvider>,
        )
    }
    const save = async () => {
        await click('Сохранить')
        await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    }
    return {read, open, click, tab, choose, save, request, master}
}

test('запись первой опоры обновляет редактор и сбрасывает прежние номера в маршрутах и архиве', async () => {
    const {open, tab, save, click, request} = setup()
    const keys = [
        queryKeys.routesEditor.list(12, false),
        queryKeys.routesEditor.list(12, true),
        queryKeys.home.diagnosisRoute(12, 1),
        queryKeys.home.acousticRecords(12, '2026-12-01', false, null),
        queryKeys.home.archivedDiagnosis(12, 7),
    ]
    for (const key of keys) queryClient.setQueryData(key, [])
    const other = queryKeys.routesEditor.list(13, false)
    queryClient.setQueryData(other, [])
    const fallback = request.getMockImplementation()!
    const digest = 'A'.repeat(64)
    const moves = [{fulcrumId: 'f2', blockId: 'b', oldNumber: 2, newNumber: 12}]
    const blockStarts = [{blockId: 'b', expectedFirst: 2, newFirst: 12}]
    let applied = false
    request.mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.previewFulcrumRenumber)
            return parse({
                unitId: 12,
                moves,
                blockStarts,
                canApply: true,
                digestSha256: digest,
                writeSnapshotDigestSha256: digest,
                writePreflight: {technicalReady: true},
                databaseWritePerformed: false,
                deviceWritePerformed: false,
            })
        if (args.method === apiMethods.applyFulcrumRenumber) {
            applied = true
            return parse({
                uid: 12,
                moves,
                committed: true,
                databaseWritePerformed: true,
                deviceWritePerformed: false,
                previewDigestSha256: digest,
            })
        }
        if (applied && args.method === apiMethods.getList)
            return parse([
                {
                    ...unit,
                    blocks: [unit.blocks[0], {...unit.blocks[1], first_fulcrum: '12'}],
                    fulcrums: [unit.fulcrums[0], {...unit.fulcrums[1], number: 12}],
                },
            ])
        return fallback(args, parse)
    })
    await open()
    fill('Первая опора', '12')
    await save()
    expect(applied).toBe(true)
    for (const key of keys) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false)
    await tab('Опоры')
    await click('Редактировать опору f2')
    expect(field('Номер опоры f2')).toHaveValue(12)
})

test('очистка поля и ввод первой опоры сохраняют сдвиг, отмена карточки возвращает номер черновика', async () => {
    const {open, click, tab, request} = setup()
    await open()
    fill('Первая опора', '')
    fill('Первая опора', '1')
    fill('Первая опора', '12')
    await tab('Опоры')
    await click('Редактировать опору f2')
    expect(field('Номер опоры f2')).toHaveValue(12)
    fill('Номер опоры f2', '15')
    await click('Отменить правки опоры')
    await click('Редактировать опору f2')
    expect(field('Номер опоры f2')).toHaveValue(12)
    await click('Отменить правки опоры')
    await click('Отмена')
    await click('Редактировать опору f2')
    expect(field('Номер опоры f2')).toHaveValue(2)
    expect(request.mock.calls.some(([r]) => r.method === apiMethods.applyFulcrumRenumber)).toBe(
        false,
    )
})

test('повторное открытие сохраняет свойства блока, режим вала и передачу от соседнего блока', async () => {
    const {open, click, tab, choose, save, read, master} = setup()
    const first = await open()
    fill('Номер блока', '4')
    fill('Первый вал', '5')
    fill('Название блока', 'Вентилятор 2')
    await choose('Тип блока', 'Вентилятор')
    fill('Межремонтный период, час', '8000')
    fill('Макс. виброскорость, мм/с', '7.5')
    fill('Нижняя граница', '22.5')
    fill('Верхняя граница', '31.5')
    await tab('Валы')
    await click('Редактировать вал s2')
    fill('Название вала s2', 'Ротор')
    await choose('Ведущий вал s2', 'Вход / Двигатель')
    await choose('Передача вала s2', 'Муфта')
    await choose('Режим расчёта s2', 'С уточнением на опорах')
    await click('Подтвердить вал s2')
    await save()
    first.unmount()
    const saved = await read()
    expect(master()).toBe(5)
    expect(saved.blocks).toEqual([
        {...unit.blocks[0], blockNumber: 1},
        {
            id: 'b',
            first_fulcrum: '2',
            blockNumber: 4,
            first_shaft: '5',
            name: 'Вентилятор 2',
            type: 5,
            btwRepair: 8000,
            foMin: 22.5,
            foMax: 31.5,
            maxSpeed: 7.5,
        },
    ])
    expect(saved.shafts).toEqual([
        unit.shafts[0],
        {
            ...unit.shafts[1],
            number: '5',
            name: 'Ротор',
            drivingShaft: 's1',
            transmission: 't',
            calculationMode: 'with_supports',
            sfMode: 2,
        },
    ])
    expect(saved.transmissions[0]).toMatchObject({master: 's1', slave: 's2'})
    await open()
    const checkBlock = () => {
        expect(field('Название блока')).toHaveValue('Вентилятор 2')
        expect(combo('Тип блока')).toHaveTextContent('Вентилятор')
        expect(field('Номер блока')).toHaveValue(4)
        expect(field('Первый вал')).toHaveValue(5)
        expect(field('Первая опора')).toHaveValue(2)
        expect(field('Межремонтный период, час')).toHaveValue(8000)
        expect(field('Макс. виброскорость, мм/с')).toHaveValue('7,5')
        expect(field('Нижняя граница')).toHaveValue(22.5)
        expect(field('Верхняя граница')).toHaveValue(31.5)
    }
    checkBlock()
    fill('Название блока', 'Изменено')
    await choose('Тип блока', 'Насос')
    fill('Номер блока', '3')
    fill('Первый вал', '4')
    fill('Первая опора', '6')
    fill('Межремонтный период, час', '9000')
    fill('Макс. виброскорость, мм/с', '6')
    fill('Нижняя граница', '20')
    fill('Верхняя граница', '30')
    await click('Отмена')
    checkBlock()
    expect(button('Сохранить')).toBeDisabled()
    await tab('Валы')
    expect(button('Редактировать вал s2')).toHaveTextContent('Ротор')
    await click('Редактировать вал s2')
    expect(combo('Ведущий вал s2')).toHaveTextContent('Вход / Двигатель')
    expect(combo('Передача вала s2')).toHaveTextContent('Муфта')
    expect(combo('Режим расчёта s2')).toHaveTextContent('С уточнением на опорах')
    await choose('Ведущий вал s2', 'Без ведущего вала')
    await choose('Режим расчёта s2', 'Без уточнения')
    fill('Название вала s2', 'Отмена')
    await click('Отменить правки вала s2')
    expect(button('Сохранить')).toBeDisabled()
    expect(button('Редактировать вал s2')).toHaveTextContent('Ротор')
})

test('опора Ref показывает три коэффициента и сохраняет только изменённую ось в исходных полях', async () => {
    const imported = {
        id: 'f2',
        name: 'Задняя',
        shaft: 's2',
        number: 2,
        vSensibility: 1.25,
        hSensibility: 2.5,
        aSensibility: 3.75,
    }
    const {open, click, tab, save, read} = setup(false, {
        ...unit,
        fulcrums: [unit.fulcrums[0]!, imported],
    })
    const edit = async () => {
        const view = await open()
        await tab('Опоры')
        await click('Редактировать опору f2')
        await click('Чувствительность датчиков')
        return view
    }
    const view = await edit()
    expect(field('Вертикальная чувствительность f2')).toHaveValue(1.25)
    expect(field('Горизонтальная чувствительность f2')).toHaveValue(2.5)
    expect(field('Осевая чувствительность f2')).toHaveValue(3.75)
    const input = field('Горизонтальная чувствительность f2')
    const user = userEvent.setup()
    await user.clear(input)
    await user.type(input, '1.625')
    await save()
    view.unmount()
    expect((await read()).fulcrums).toEqual([unit.fulcrums[0], {...imported, hSensibility: 1.625}])
    await edit()
    expect(field('Горизонтальная чувствительность f2')).toHaveValue(1.625)
})

test('при снятии вала опора без собственного поля block остаётся в своём блоке и сохраняет три чувствительности', async () => {
    const {open, click, tab, choose, save, read} = setup()
    const first = await open()
    await tab('Опоры')
    await click('Редактировать опору f2')
    await choose('Вал опоры f2', 'Без вала')
    expect(combo('Вал опоры f2')).toHaveTextContent('Без вала')
    fill('Название опоры f2', 'Корпус')
    await click('Чувствительность датчиков')
    fill('Вертикальная чувствительность f2', '1.25')
    fill('Горизонтальная чувствительность f2', '2.75')
    fill('Осевая чувствительность f2', '3.125')
    await save()
    fill('Название опоры f2', 'Отменить')
    await choose('Вал опоры f2', 'Выход')
    fill('Вертикальная чувствительность f2', '99')
    await click('Отменить правки опоры')
    expect(button('Сохранить')).toBeDisabled()
    first.unmount()
    const saved = await read()
    expect(saved.fulcrums).toEqual([
        unit.fulcrums[0],
        {
            ...unit.fulcrums[1],
            block: 'b',
            shaft: '',
            name: 'Корпус',
            verticalSensitivity: '1.25',
            horizontalSensitivity: '2.75',
            axialSensitivity: '3.125',
        },
    ])
    expect(saved.bearings).toEqual(unit.bearings)
    expect(saved.possible_defects).toEqual(unit.possible_defects)
    await open()
    await tab('Опоры')
    expect(button('Редактировать опору f2')).toHaveTextContent('Корпус')
    await click('Редактировать опору f2')
    expect(combo('Вал опоры f2')).toHaveTextContent('Без вала')
    await click('Чувствительность датчиков')
    expect(field('Вертикальная чувствительность f2')).toHaveValue(1.25)
    expect(field('Горизонтальная чувствительность f2')).toHaveValue(2.75)
    expect(field('Осевая чувствительность f2')).toHaveValue(3.125)
})

test('отказ записи сохраняет черновик, общая отмена возвращает свойства блока, вала и опоры', async () => {
    const {open, click, tab, choose, request, read} = setup(true)
    const before = await read()
    await open()
    fill('Название блока', 'Другая машина')
    fill('Межремонтный период, час', '100')
    await tab('Валы')
    await click('Редактировать вал s2')
    fill('Название вала s2', 'Другой вал')
    await choose('Режим расчёта s2', 'С уточнением на валах')
    await tab('Опоры')
    await click('Редактировать опору f2')
    fill('Название опоры f2', 'Другая опора')
    await click('Чувствительность датчиков')
    fill('Осевая чувствительность f2', '88')
    await click('Сохранить')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Сервер отклонил запись'))
    expect(field('Название опоры f2')).toHaveValue('Другая опора')
    await click('Отмена')
    expect(button('Редактировать опору f2')).toHaveTextContent('Задняя')
    await tab('Валы')
    expect(button('Редактировать вал s2')).toHaveTextContent('Выход')
    await tab('Общие')
    expect(field('Название блока')).toHaveValue('Насос')
    expect(field('Межремонтный период, час')).toHaveValue(9000)
    expect(button('Сохранить')).toBeDisabled()
    expect(request.mock.calls.filter(([args]) => args.method === apiMethods.update)).toHaveLength(1)
    expect(await read()).toEqual(before)
})

test('для старого вала без calculationMode отображается сохранённый код режима', async () => {
    const {open, click, tab} = setup()
    await open()
    await click('Двигатель')
    await tab('Валы')
    await click('Редактировать вал s1')
    expect(combo('Режим расчёта s1')).toHaveTextContent('С уточнением на валах')
    expect(button('Сохранить')).toBeDisabled()
})
