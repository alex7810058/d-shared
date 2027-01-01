import {QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi} from '@/entities/aggregate'
import {apiMethods, queryClient} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {AggregateEditor} from '../ui/AggregateEditor'
import {mockShaftApi, original} from './fixtures/middle-shaft'

const unit = {
    ...original,
    blocks: [...original.blocks, {id: 'c', name: 'Насос', first_shaft: '3', first_fulcrum: '4'}],
    shafts: [
        ...original.shafts.slice(0, 2),
        {id: 's3', block: 'c', number: '3'},
        {id: 's4', block: 'c', number: '4'},
    ],
    fulcrums: original.fulcrums.map((f) => (f.shaft === 's3' ? {...f, block: 'c'} : f)),
    transmissions: [
        {
            ...original.transmissions[0]!,
            name: 'ЗП N=20/40',
            type: 'gear',
            kind: 'gear',
            drivingElement: '20',
            drivenElement: '40',
            numMaster: 20,
            numSlave: 40,
            ratio: '0.5',
            ratioSource: 'MasterSlave',
            transmissionRatio: 'by_teeth',
        },
    ],
}
const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    routers.splice(0).forEach((router) => router.dispose())
})

function setup(refuse: string | false = false) {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    for (const kind of ['success', 'error', 'warning'] as const)
        vi.spyOn(toast, kind).mockReturnValue('test')
    const api = mockShaftApi(refuse, unit)
    const user = userEvent.setup()
    const click = (name: string | RegExp) => user.click(screen.getByRole('button', {name}))
    const tab = (name: string) => user.click(screen.getByRole('tab', {name}))
    const combo = (name: string | RegExp) => screen.getByRole('combobox', {name})
    async function select(name: string | RegExp, option: string) {
        await user.click(combo(name))
        await user.click(screen.getByRole('option', {name: option}))
    }
    async function open() {
        const saved = aggregateDraftApi.parse(await aggregateDraftApi.read(unit.id), unit.id)
        const router = createMemoryRouter([
            {path: '/', element: <AggregateEditor original={saved} />},
            {path: '/home', element: <p>Главная</p>},
        ])
        routers.push(router)
        const {unmount} = render(
            <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
            </QueryClientProvider>,
        )
        return {saved, unmount, router}
    }
    return {open, click, tab, combo, select, user, ...api}
}

function fill(label: RegExp, value: string) {
    fireEvent.change(screen.getByRole('spinbutton', {name: label}), {target: {value}})
}

test('подтверждение и отмена правок передачи сохраняют смысл после смены блока', async () => {
    const {open, click, tab} = setup()
    await open()
    await tab('Передачи')
    await click('Редактировать передачу ЗП N=20/40')
    fill(/Ведомый элемент/, '50')
    await click('Насос')
    await click('Добавить')
    fill(/Ведущий элемент/, '10')
    fill(/Ведомый элемент/, '30')
    await click('Подтвердить передачу')
    await click('Блок')
    await click('Отменить правки передачи')
    expect(screen.getByRole('button', {name: 'Редактировать передачу ЗП N=20/40'})).toBeVisible()
    await click('Насос')
    await click('Редактировать передачу ЗП N=10/30')
    fill(/Ведомый элемент/, '60')
    await click('Отменить правки передачи')
    expect(screen.getByRole('button', {name: 'Редактировать передачу ЗП N=10/30'})).toBeVisible()
})

test('передачи двух блоков после записи и нового чтения, один ведущий для нескольких валов', async () => {
    const {open, click, tab, select, combo, user, master, request} = setup()
    const editor = await open()
    await tab('Передачи')
    await click('Редактировать передачу ЗП N=20/40')
    fill(/Ведущий элемент/, '30')
    await click('Подтвердить передачу')
    await click('Насос')
    await click('Добавить')
    await select(/Тип передачи/, 'Ременная')
    fill(/Ведущий элемент/, '80')
    fill(/Ведомый элемент/, '160')
    expect(screen.getByLabelText(/Передаточное отношение/)).toHaveValue(0.5)
    await click('Подтвердить передачу')
    await click('Добавить')
    await select(/Тип передачи/, 'Муфта')
    fill(/Ведущий элемент/, '24')
    expect(screen.getByLabelText(/Передаточное отношение/)).toHaveValue(1)
    await click('Подтвердить передачу')
    await tab('Валы')
    await click('Редактировать вал s3')
    await select('Ведущий вал s3', 'Вал 1 / Блок')
    await select('Передача вала s3', 'РП N=80/160')
    await click('Подтвердить вал s3')
    await click('Редактировать вал s4')
    await select('Ведущий вал s4', 'Вал 3 / Насос')
    await user.click(combo('Передача вала s4'))
    expect(screen.getAllByRole('option').map((item) => item.textContent)).toEqual([
        'Без передачи',
        'Мф N=24',
    ])
    await user.click(screen.getByRole('option', {name: 'Мф N=24'}))
    await click('Подтвердить вал s4')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    editor.unmount()
    queryClient.clear()
    const {saved} = await open()
    expect(master()).toBe(2)
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.updateProperties)).toBe(
        false,
    )
    expect(saved.transmissions).toMatchObject([
        {master: 's1', slave: 's2', ratio: '0.75', numMaster: 30, numSlave: 40},
        {block: 'c', type: 'belt', master: 's1', slave: 's3', ratio: '0.5'},
        {block: 'c', type: 'sleeve', master: 's3', slave: 's4', ratio: '1'},
    ])
    await tab('Валы')
    expect(screen.getByText('Ведомые валы: Вал 2, Вал 3')).toBeVisible()
    await click('Насос')
    await click('Редактировать вал s3')
    expect(combo('Ведущий вал s3')).toHaveTextContent('Вал 1 / Блок')
    expect(combo('Передача вала s3')).toHaveTextContent('РП N=80/160')
    await click('Редактировать вал s4')
    expect(combo('Передача вала s4')).toHaveTextContent('Мф N=24')
})

test.each([
    ['Сохранить', '/'],
    ['Сохранить и уйти', '/home'],
] as const)(
    'после записи без передачи сообщает номера валов и завершает действие «%s»',
    async (action, path) => {
        const {open, click, tab, user} = setup()
        const {router} = await open()
        await tab('Передачи')
        await click('Удалить передачу t1')
        await click('Удалить')
        expect(toast.warning).not.toHaveBeenCalled()
        if (action === 'Сохранить и уйти') void router.navigate(path)
        await user.click(await screen.findByRole('button', {name: action}))
        await waitFor(() => expect(toast.warning).toHaveBeenCalled())
        await waitFor(() => expect(router.state.location.pathname).toBe(path))
        expect(toast.warning).toHaveBeenCalledExactlyOnceWith(
            'Конфигурация сохранена. Нет передачи с ведущего вала 1 для вала 2.',
        )
    },
)

test('при отказе API после удаления передачи правки остаются до общей отмены', async () => {
    const {open, click, tab, combo, request} = setup(
        'FRONTRE_TOPOLOGY_RESTORE_CONFLICT: s2.drivingShaft/transmission: incomplete saved shaft transmission pair',
    )
    await open()
    await tab('Валы')
    await click('Редактировать вал s2')
    await tab('Передачи')
    await click('Удалить передачу t1')
    await click('Удалить')
    await tab('Валы')
    await click('Отменить правки вала s2')
    await click('Сохранить')
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
            expect.stringContaining('ведущий вал без передачи'),
        ),
    )
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.warning).not.toHaveBeenCalled()
    const write = request.mock.calls.find(([args]) => args.method === apiMethods.update)?.[0]
    expect(write?.data).toMatchObject({transmissions: '[]'})
    await click('Редактировать вал s2')
    expect(combo('Передача вала s2')).toHaveTextContent('Без передачи')
    expect(combo('Ведущий вал s2')).toHaveTextContent('Вал 1 / Блок')
    await click('Отмена')
    await click('Редактировать вал s2')
    expect(combo('Передача вала s2')).toHaveTextContent('ЗП N=20/40')
})
