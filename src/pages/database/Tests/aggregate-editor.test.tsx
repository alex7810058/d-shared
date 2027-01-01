import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createHashRouter, createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {RequireSession} from '@/app/RequireSession'
import {schemeImagesApi} from '@/entities/aggregate'
import {diagnosisRepository} from '@/entities/diagnosis'
import {useSessionStore} from '@/entities/session'
import {catalogsRepository} from '@/features/catalog-tree'
import {LoginPage} from '@/pages/login'
import {apiMethods, queryClient, queryKeys, diezApi} from '@/shared/api'
import {paths} from '@/shared/config/routes'
import {saveWorkspacePosition} from '@/shared/lib/workspace-position'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {AggregateReloadRequiredError} from '../api/save-errors'
import {AggregateEditor} from '../ui/AggregateEditor'
import {removalPreview} from './fixtures/shaft-removal'

const original = {
    id: 12,
    name: 'Насос',
    unitid: 'P-12',
    deleted_at: null,
    blocks: [{id: 'b', name: 'Блок', first_shaft: '1', first_fulcrum: '1', custom: {keep: true}}],
    shafts: [{id: 's', name: 'Вал', block: 'b', number: '1'}],
    fulcrums: [],
    transmissions: [],
    bearings: [],
    supplements: [],
    possible_defects: [],
}
const routers: ReturnType<typeof createMemoryRouter>[] = []
function setup(unit: AggregateDraft = original) {
    const router = createMemoryRouter(
        [
            {path: '/database', element: <AggregateEditor original={structuredClone(unit)} />},
            {path: '/', element: <p>Главная</p>},
        ],
        {initialEntries: ['/database?node=unit:12']},
    )
    routers.push(router)
    const {unmount} = render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    return {router, user: userEvent.setup(), unmount}
}

test('название агрегата показано в заголовке без поля редактирования', () => {
    setup()
    expect(screen.getByRole('heading', {name: 'P-12 · Насос'})).toBeInTheDocument()
    expect(screen.queryByLabelText('Название агрегата')).not.toBeInTheDocument()
})

test('отмена восстанавливает нормализованный черновик без повторной загрузки схемы', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({
        functional: 'data:image/png;base64,YQ==',
        cinematic: '',
    })
    const {user} = setup({...original, fulcrums: [{id: 'f1', shaft: 's', block: 'b'}]})
    const image = await screen.findByAltText('Функциональная схема')
    fireEvent.load(image)
    const save = screen.getByRole('button', {name: 'Сохранить'})
    expect(save).toBeDisabled()
    await user.type(screen.getByLabelText('Название блока'), ' 2')
    expect(save).toBeEnabled()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(save).toBeDisabled()
    expect(screen.queryByText('Есть несохранённые изменения')).not.toBeInTheDocument()
    expect(screen.queryByText('Все несохранённые изменения отменены.')).not.toBeInTheDocument()
    expect(screen.getByAltText('Функциональная схема')).toBe(image)
})

test('выноска показывает виброскорость из подробностей последнего сохранённого диагноза', async () => {
    const run = {id: 75, date: '2026-11-09T09:00:00Z'}
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({
        functional: 'data:image/png;base64,YQ==',
        cinematic: '',
    })
    const latest = vi.spyOn(diagnosisRepository, 'getLatest').mockResolvedValue({
        date: run.date,
        runId: run.id,
        blocks: [],
        partial: false,
    })
    const details = vi.spyOn(diagnosisRepository, 'getById').mockResolvedValue({
        date: run.date,
        blocks: [],
        partial: false,
        vibrations: [{fulcrumNumber: 1, direction: 'В', value: 3.49}],
    })
    setup({
        ...original,
        fulcrums: [
            {id: 'f1', shaft: 's', number: '1', placement: {functional: '(10%, 10%)(30%, 30%)'}},
        ],
    })
    const note = await screen.findByRole('button', {name: 'Выноска опоры 1'})
    await waitFor(() => expect(note).toHaveTextContent('В 3,49'))
    expect(note).not.toHaveTextContent(/[ГО]/)
    expect(latest).toHaveBeenCalledWith(12)
    expect(details).toHaveBeenCalledWith(12, run)
})

test('восстанавливает номера опор при открытии для карточек и списка схемы', async () => {
    const unit = {
        ...original,
        blocks: [{...original.blocks[0]!, first_fulcrum: '3'}],
        fulcrums: [
            {id: 'f1', shaft: 's', name: 'Опора'},
            {id: 'f2', shaft: 's', name: 'Опора'},
        ],
    }
    const {user} = setup(unit)
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    expect(screen.getByText('3: Опора 3')).toBeVisible()
    expect(screen.getByText('4: Опора 4')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Опора'}))
    expect(screen.getByRole('button', {name: '3. Опора 3'})).toBeVisible()
    expect(screen.getByRole('button', {name: '4. Опора 4'})).toBeVisible()
})

test('загрузка изображений показана на схеме, но не в заголовке', () => {
    vi.spyOn(schemeImagesApi, 'load').mockReturnValue(new Promise(() => {}))
    setup()
    expect(screen.queryByText('Загрузка изображений схем…')).not.toBeInTheDocument()
    expect(screen.getByRole('status', {name: 'Загрузка изображения схемы'})).toBeVisible()
    expect(screen.queryByText('Изображение отсутствует')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Загрузить изображение')).not.toBeInTheDocument()
})

test('при ошибке загрузки схемы кнопка повтора не показывается', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockRejectedValue(new Error('Ошибка загрузки'))
    setup()
    await screen.findByText('Не удалось загрузить изображения схем.')
    expect(screen.queryByRole('button', {name: 'Повторить загрузку'})).not.toBeInTheDocument()
})

test('удаление блока требует подтверждения и отмена сохраняет блок', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('button', {name: 'Удалить блок Блок'}))
    expect(screen.getByRole('dialog', {name: 'Удаление блока'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отмена удаления'}))
    expect(screen.getByRole('button', {name: 'Удалить блок Блок'})).toBeInTheDocument()
})

test('сохранённый блок удаляется в редакторе и отказ сервера показывается пользователю', async () => {
    const unit = {...original, blocks: [...original.blocks, {id: 'b2', name: 'Другой блок'}]}
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockRejectedValue(Error('Сервер отклонил удаление блока'))
    const notice = vi.spyOn(toast, 'error').mockReturnValue('test')
    const {user} = setup(unit)
    await user.click(screen.getByRole('button', {name: 'Удалить блок Блок'}))
    await user.click(
        within(screen.getByRole('dialog', {name: 'Удаление блока'})).getByRole('button', {
            name: 'Удалить',
        }),
    )
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(notice).toHaveBeenCalledWith('Сервер отклонил удаление блока'))
    expect(save.mock.calls[0]?.[1].blocks.map((block) => block.id)).toEqual(['b2'])
    expect(screen.getByRole('button', {name: 'Удалить блок Другой блок'})).toBeInTheDocument()
})

test('удаление передачи можно отменить', async () => {
    const unit = {...original, transmissions: [{id: 't', name: 'Передача', block: 'b'}]}
    const {user} = setup(unit)
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Удалить передачу t'}))
    expect(screen.getByRole('dialog', {name: 'Удаление передачи'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отмена удаления'}))
    expect(screen.getByRole('button', {name: 'Удалить передачу t'})).toBeInTheDocument()
})

test.each([
    {tab: 'Валы', button: 'Удалить вал s', title: 'Удаление вала'},
    {tab: 'Опоры', button: 'Удалить опору f', title: 'Удаление опоры'},
])(
    'подтверждение $title закрывается по Escape и возвращает фокус',
    async ({tab, button, title}) => {
        vi.spyOn(diezApi, 'request').mockImplementation(async ({data}, parse) =>
            parse(removalPreview(12, 1, data)),
        )
        const {user} = setup({
            ...original,
            fulcrums: [{id: 'f', name: 'Опора', shaft: 's', number: '1'}],
        })
        await user.click(screen.getByRole('tab', {name: tab}))
        const trigger = screen.getByRole('button', {name: button})
        await user.click(trigger)
        expect(screen.getByRole('dialog', {name: title})).toContainElement(
            document.activeElement as HTMLElement,
        )
        await user.keyboard('{Escape}')
        expect(screen.queryByRole('dialog', {name: title})).not.toBeInTheDocument()
        expect(trigger).toHaveFocus()
    },
)

test('удаление дефекта можно отменить', async () => {
    const unit = {...original, possible_defects: [{id: 'd', name: 'Дефект', block: 'b'}]}
    const {user} = setup(unit)
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await user.click(screen.getByRole('button', {name: 'Удалить дефект Дефект'}))
    expect(screen.getByRole('dialog', {name: 'Удаление дефекта'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отмена удаления'}))
    expect(screen.getByRole('button', {name: 'Удалить дефект Дефект'})).toBeInTheDocument()
})

test('удаление довеска можно отменить', async () => {
    const unit = {...original, supplements: [{id: 'x', shaft: 's', type: 'wheel', nblades: '8'}]}
    const {user} = setup(unit)
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Редактировать вал s'}))
    await user.click(screen.getByRole('button', {name: 'Довески'}))
    await user.click(screen.getByRole('button', {name: 'Удалить Колесо 8'}))
    expect(screen.getByRole('dialog', {name: 'Удаление довеска'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отмена удаления'}))
    expect(screen.getByRole('button', {name: 'Удалить Колесо 8'})).toBeInTheDocument()
})

test('отмена новой передачи удаляет её из черновика', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    expect(screen.getByLabelText(/Тип передачи/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отменить правки передачи'}))
    expect(screen.queryByLabelText(/Тип передачи/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: /Удалить передачу/})).not.toBeInTheDocument()
})

test('отмена новой опоры удаляет её из черновика', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    const before = screen.queryAllByRole('button', {name: /Редактировать опору/}).length
    await user.click(screen.getByRole('button', {name: 'Добавить опору'}))
    await user.click(screen.getByRole('button', {name: 'Отменить правки опоры'}))
    expect(screen.queryAllByRole('button', {name: /Редактировать опору/})).toHaveLength(before)
})

test('удаление выбранного вала убирает все его сохранённые опоры', async () => {
    const {user} = setup({
        ...original,
        shafts: [...original.shafts, {id: 'other', block: 'b', number: '2'}],
        fulcrums: [
            {id: 'f1', shaft: 's', number: '1', name: 'Левая'},
            {id: 'f2', shaft: 's', number: '2', name: 'Правая'},
            {id: 'f3', shaft: 'other', number: '3', name: 'Соседняя'},
        ],
    })
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    vi.spyOn(diezApi, 'request').mockImplementation(async ({data}, parse) =>
        parse(removalPreview(12, 1, data)),
    )
    await user.click(screen.getByRole('button', {name: 'Удалить вал s'}))
    await user.click(
        within(screen.getByRole('dialog', {name: 'Удаление вала'})).getByRole('button', {
            name: 'Удалить',
        }),
    )
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    expect(screen.getAllByRole('button', {name: /Редактировать опору/})).toHaveLength(1)
    expect(screen.getByText(/Соседняя/)).toBeInTheDocument()
})

test('отмена нового вала удаляет созданные вместе с ним опоры', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Добавить вал'}))
    await user.click(screen.getByRole('button', {name: /Отменить правки вала/}))
    expect(screen.getAllByRole('button', {name: /Редактировать вал/})).toHaveLength(1)
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    expect(screen.queryAllByRole('button', {name: /Редактировать опору/})).toHaveLength(0)
})

test('шапка управления довесками находится вне прокрутки содержимого', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Редактировать вал s'}))
    await user.click(screen.getByRole('button', {name: 'Довески'}))
    await user.click(screen.getByRole('button', {name: 'Добавить довесок'}))
    const title = screen.getByRole('heading', {name: 'Управление довесками'})
    expect(title.closest('[data-slot="scroll-area"]')).toBeNull()
    expect(title.parentElement).toHaveAttribute('data-slot', 'dialog-content')
})

test('отмена нового вала удаляет связанный с ним довесок', async () => {
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockImplementation(async (_base, draft) => [draft])
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Добавить вал'}))
    await user.click(screen.getByRole('combobox', {name: /Ведущий вал/}))
    await user.click(screen.getByRole('option', {name: 'Без ведущего вала'}))
    await user.click(screen.getByRole('button', {name: 'Довески'}))
    await user.click(screen.getByRole('button', {name: 'Добавить довесок'}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    await user.click(screen.getByRole('button', {name: /Отменить правки вала/}))
    expect(screen.queryByRole('button', {name: 'Колесо'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Добавить вал'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalled())
    expect(save.mock.calls[0]?.[1].supplements ?? []).toEqual([])
})

test('после общей записи отмена правок сохраняет новую передачу', async () => {
    vi.spyOn(aggregateDraftApi, 'save').mockImplementation(async (_base, draft) => [draft])
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await user.clear(screen.getByLabelText(/Ведущий элемент/))
    await user.type(screen.getByLabelText(/Ведущий элемент/), '1')
    await user.clear(screen.getByLabelText(/Ведомый элемент/))
    await user.type(screen.getByLabelText(/Ведомый элемент/), '1')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    await user.click(screen.getByRole('button', {name: 'Отменить правки передачи'}))
    expect(screen.getByRole('button', {name: /Редактировать передачу/})).toBeInTheDocument()
})

test('поля блока сгруппированы как на согласованном экране', () => {
    setup()
    expect(screen.getByRole('heading', {name: 'Общие'})).toBeInTheDocument()
    expect(
        screen.getByRole('heading', {name: 'Границы поиска оборотной частоты, Гц'}),
    ).toBeInTheDocument()
    expect(
        screen
            .getByLabelText('Тип блока')
            .compareDocumentPosition(screen.getByLabelText('Межремонтный период, час')) &
            Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
})

test('режим расчёта и чувствительность сохраняются в общем черновике и сбрасываются отменой', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.click(screen.getByRole('combobox', {name: /Режим расчёта/}))
    await user.click(screen.getByRole('option', {name: 'С уточнением на валах'}))
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    await user.click(screen.getByRole('button', {name: 'Добавить опору'}))
    await openFulcrums(user)
    await user.clear(screen.getByLabelText(/Вертикальная чувствительность/))
    await user.type(screen.getByLabelText(/Вертикальная чувствительность/), '12')
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    expect(screen.getByRole('combobox', {name: /Режим расчёта/})).toHaveTextContent(
        'С уточнением на валах',
    )
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    expect(screen.getByLabelText(/Вертикальная чувствительность/)).toHaveValue(12)
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByLabelText(/Вертикальная чувствительность/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    expect(screen.getByRole('combobox', {name: /Режим расчёта/})).toHaveTextContent('Без уточнения')
})

test('общая запись включает режим вала и чувствительность опоры', async () => {
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockImplementation(async (_base, draft) => [draft])
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.click(screen.getByRole('combobox', {name: /Режим расчёта/}))
    await user.click(screen.getByRole('option', {name: 'С уточнением на опорах'}))
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    await user.click(screen.getByRole('button', {name: 'Добавить опору'}))
    await openFulcrums(user)
    await user.clear(screen.getByLabelText(/Вертикальная чувствительность/))
    await user.type(screen.getByLabelText(/Вертикальная чувствительность/), '12')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save.mock.calls[0]?.[1]).toMatchObject({
        shafts: [{calculationMode: 'with_supports'}],
        fulcrums: [{verticalSensitivity: '12'}],
    })
})
beforeEach(() => {
    vi.spyOn(toast, 'success').mockReturnValue('test')
    vi.spyOn(toast, 'error').mockReturnValue('test')
})

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    routers.splice(0).forEach((router) => router.dispose())
})

test('рассчитывает отношение и название передачи при вводе параметров', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    expect(screen.getByRole('combobox', {name: /Способ задания отношения/})).toHaveTextContent(
        'Задается числом зубьев',
    )
    expect(screen.getByLabelText(/Ведущий элемент/)).toHaveValue(0)
    expect(screen.getByLabelText(/Ведомый элемент/)).toHaveValue(0)
    expect(screen.queryByText(/tr-[0-9a-f]{8}-/)).not.toBeInTheDocument()
    await user.clear(screen.getByLabelText(/Ведущий элемент/))
    await user.type(screen.getByLabelText(/Ведущий элемент/), '1')
    await user.clear(screen.getByLabelText(/Ведомый элемент/))
    await user.type(screen.getByLabelText(/Ведомый элемент/), '3')
    expect(screen.getByLabelText(/Передаточное отношение/)).toHaveValue(1 / 3)
    expect(screen.getByText('ЗП N=1/3')).toBeInTheDocument()
    await user.clear(screen.getByLabelText(/Ведомый элемент/))
    await user.type(screen.getByLabelText(/Ведомый элемент/), '0')
    expect(screen.getByLabelText(/Передаточное отношение/)).toHaveValue(null)
    await user.click(screen.getByRole('combobox', {name: /Тип передачи/}))
    await user.click(screen.getByRole('option', {name: 'Ременная'}))
    expect(screen.getByText('РП N=1/0')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', {name: /Тип передачи/}))
    await user.click(screen.getByRole('option', {name: 'Муфта'}))
    expect(screen.getByText('Мф N=1')).toBeInTheDocument()
})

test('хранит правки между вкладками и общая отмена сбрасывает также добавленные элементы', async () => {
    const save = vi.spyOn(aggregateDraftApi, 'save')
    const {user} = setup()
    await user.clear(screen.getByLabelText('Название блока'))
    await user.type(screen.getByLabelText('Название блока'), 'Изменённый блок')
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.click(screen.getByRole('button', {name: 'Добавить вал'}))
    expect(screen.getAllByLabelText(/Название вала/)).toHaveLength(2)
    await user.click(screen.getByRole('tab', {name: 'Общие'}))
    expect(screen.getByLabelText('Название блока')).toHaveValue('Изменённый блок')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок')
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    expect(screen.getAllByLabelText(/Название вала/)).toHaveLength(1)
    expect(save).not.toHaveBeenCalled()
})

test('передаёт правки разных вкладок общему сохранению и сохраняет неизвестные поля', async () => {
    const notice = vi.spyOn(toast, 'success').mockReturnValue('test')
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockImplementation(async (_base, draft) => [draft])
    const {user} = setup()
    await user.clear(screen.getByLabelText('Название блока'))
    await user.type(screen.getByLabelText('Название блока'), 'Новый блок')
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.clear(screen.getByLabelText('Название вала s'))
    await user.type(screen.getByLabelText('Название вала s'), 'Новый вал')
    expect(save).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save.mock.calls[0]?.[1]).toMatchObject({
        blocks: [{name: 'Новый блок', custom: {keep: true}}],
        shafts: [{name: 'Новый вал'}],
    })
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(notice).not.toHaveBeenCalled()
})

test('защищает переход на другую страницу и позволяет остаться с черновиком', async () => {
    const {user, router} = setup()
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    void router.navigate('/')
    await user.click(await screen.findByRole('button', {name: 'Остаться'}))
    expect(router.state.location.pathname).toBe('/database')
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    void router.navigate('/')
    await user.click(await screen.findByRole('button', {name: 'Уйти без сохранения'}))
    expect(await screen.findByText('Главная')).toBeInTheDocument()
})

test('сохраняет изменения перед переходом на другую страницу', async () => {
    let completeSave!: (rows: unknown[]) => void
    const saved = new Promise<unknown[]>((resolve) => {
        completeSave = resolve
    })
    const save = vi.spyOn(aggregateDraftApi, 'save').mockReturnValue(saved)
    const {user, router} = setup()
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    void router.navigate('/')
    await user.click(await screen.findByRole('button', {name: 'Сохранить и уйти'}))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(router.state.location.pathname).toBe('/database')
    const draft = save.mock.calls[0]![1]
    expect(draft.blocks[0]?.name).toBe('Блок правка')
    completeSave([draft])
    expect(await screen.findByText('Главная')).toBeInTheDocument()
})

test('при ошибке сохранения остаётся в редакторе с правками', async () => {
    vi.spyOn(aggregateDraftApi, 'save').mockRejectedValue(Error('Запись недоступна'))
    const {user, router} = setup()
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    void router.navigate('/')
    const dialog = await screen.findByRole('dialog', {name: 'Несохранённые изменения агрегата'})
    await user.click(within(dialog).getByRole('button', {name: 'Сохранить и уйти'}))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Запись недоступна')
    expect(router.state.location.pathname).toBe('/database')
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
})

test('после отказа API разрешает сменить вкладку и сохраняет введённый номер', async () => {
    const save = vi.spyOn(aggregateDraftApi, 'save').mockRejectedValue(Error('Отказ API'))
    const {user} = setup({
        ...original,
        blocks: [
            ...original.blocks,
            {id: 'other', name: 'Блок 2', first_shaft: '2', first_fulcrum: '3'},
        ],
        shafts: [...original.shafts, {id: 's2', block: 'other', number: '2'}],
    })
    const firstShaft = screen.getByLabelText('Первый вал')
    await user.clear(firstShaft)
    await user.type(firstShaft, '2')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalled())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Отказ API'))

    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    expect(screen.getByRole('tab', {name: 'Валы'})).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('dialog', {name: 'Несохранённые изменения агрегата'})).toBeNull()
    expect(screen.getByText('Есть несохранённые изменения')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', {name: 'Общие'}))
    expect(screen.getByLabelText('Первый вал')).toHaveValue(2)
})

test('защищает черновик при смене выбранного эталона', async () => {
    const {user, router} = setup()
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    void router.navigate('/database?node=unit:12&referenceNode=unit:standard:2:A')
    expect(
        await screen.findByRole('dialog', {name: 'Несохранённые изменения агрегата'}),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Остаться'}))
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
})

test('добавление и удаление блоков, передач и опор меняет только черновик до полной отмены', async () => {
    const request = vi.spyOn(diezApi, 'request')
    const {user} = setup()
    await user.click(screen.getByRole('button', {name: 'Добавить блок'}))
    await user.click(screen.getByRole('button', {name: 'Блок 2'}))
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    expect(screen.getAllByLabelText(/Тип передачи/)).toHaveLength(1)
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.click(screen.getByRole('button', {name: 'Добавить вал'}))
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    await user.click(screen.getByRole('button', {name: 'Добавить опору'}))
    await openFulcrums(user)
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Подтвердить передачу'}))
    await user.click(screen.getByRole('button', {name: /Удалить передачу/}))
    await user.click(screen.getByRole('button', {name: 'Удалить'}))
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    expect(screen.getAllByLabelText(/Номер опоры/)).toHaveLength(3)
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByRole('button', {name: 'Блок 2'})).not.toBeInTheDocument()
    expect(screen.queryAllByLabelText(/Номер опоры/)).toHaveLength(0)
    expect(request.mock.calls.filter(([args]) => args.method !== 'getList')).toHaveLength(0)
})

test('ошибка сохранения оставляет черновик и разрешает исправить данные', async () => {
    const notice = vi.spyOn(toast, 'success').mockReturnValue('test')
    vi.spyOn(aggregateDraftApi, 'save').mockRejectedValue(Error('Проверка опор не выполнена'))
    const {user} = setup()
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
            expect.stringContaining('Проверка опор не выполнена'),
        ),
    )
    expect(notice).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
})

test('в браузере отказ сессии открывает вход и возвращает черновик после авторизации', async () => {
    const session = {user: {id: 612, login: 'test', name: 'Тест'}, token: 'old'}
    useSessionStore.getState().setSession(session)
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === 'getList') return parse([original])
        if (method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: original.id,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {
                    blocks: original.blocks,
                    shafts: original.shafts,
                    fulcrums: [],
                },
            })
        if (method === 'update') throw Error('Требуется токен авторизации')
        if (method === 'login')
            return parse({id: 612, login: 'test', full_name: 'Тест', token: 'new'})
        throw Error(`Неожиданный запрос: ${method}`)
    })
    const position = `${paths.database}?node=unit:12`
    saveWorkspacePosition(612, paths.home)
    window.location.hash = position
    const router = createHashRouter([
        {path: paths.login, element: <LoginPage />},
        {
            element: <RequireSession />,
            children: [{path: paths.database, element: <AggregateEditor original={original} />}],
        },
    ])
    routers.push(router)
    const view = render(<RouterProvider router={router} />, {wrapper: AppProviders})
    const user = userEvent.setup()
    try {
        await user.type(await screen.findByLabelText('Название блока'), ' правка')
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await user.type(await screen.findByLabelText('Логин'), 'test')
        expect(router.state.location.pathname).toBe(paths.login)
        expect(localStorage.getItem('diez.session')).toBeNull()
        await user.type(screen.getByLabelText('Пароль'), 'test-password')
        await user.click(screen.getByRole('button', {name: 'Войти'}))
        expect(await screen.findByLabelText('Название блока')).toHaveValue('Блок правка')
        expect(router.state.location.search).toBe('?node=unit:12')
        await user.click(screen.getByRole('button', {name: 'Отмена'}))
    } finally {
        view.unmount()
        useSessionStore.getState().clearSession()
        localStorage.removeItem('diez.workspace.612')
        window.location.hash = ''
    }
})

test('принудительный выход сохраняет несохранённые правки для повторного входа', async () => {
    const session = {user: {id: 614, login: 'test', name: 'Тест'}, token: 'old'}
    useSessionStore.getState().setSession(session)
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === 'getList') return parse([original])
        throw Error(`Неожиданный запрос: ${method}`)
    })
    const {user, unmount} = setup()
    await user.type(screen.getByLabelText('Название блока'), ' правка')

    window.dispatchEvent(new Event('diez-session-expired'))
    unmount()
    useSessionStore.getState().clearSession()
    useSessionStore.getState().setSession({...session, token: 'new'})

    const reopened = setup()
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    await reopened.user.click(screen.getByRole('button', {name: 'Отмена'}))
    reopened.unmount()
    useSessionStore.getState().clearSession()
})

test('отказ сервера удалить сохранённую опору оставляет черновик доступным для редактирования', async () => {
    const unit = {
        ...original,
        shafts: [
            ...original.shafts,
            {id: '__fp__', _dies_aggregate_properties_v1: {masterShaftNo: 1}},
        ],
        fulcrums: [{id: 'f1', shaft: 's', block: 'b', number: '1'}],
        bearings: [{id: 'bearing1', fulcrum: 'f1'}],
    }
    const notice = vi.spyOn(toast, 'error').mockReturnValue('test')
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method, data}, parse) => {
        if (method === apiMethods.previewShaftRemoval) return parse(removalPreview(12, 1, data))
        if (method === 'getList') return parse([unit])
        if (method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: unit.blocks, shafts: [], fulcrums: []},
            })
        if (method === 'update')
            throw Error('FULCRUM_EXISTING_ID_REMOVAL_REQUIRES_DEPENDENCY_AUDIT: f1')
        throw Error(`Неожиданный запрос: ${method}`)
    })
    const {user} = setup(unit)
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Удалить вал s'}))
    await user.click(
        within(screen.getByRole('dialog', {name: 'Удаление вала'})).getByRole('button', {
            name: 'Удалить',
        }),
    )
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))

    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
            expect.stringContaining('Сервер отклонил удаление опор.'),
        ),
    )
    expect(notice).toHaveBeenCalledWith(
        'Сервер отклонил удаление опор. В базе осталась прежняя конфигурация. Вернитесь в редактор агрегата, чтобы исправить или отменить правки.',
    )
    expect(screen.queryByRole('button', {name: 'Загрузить сохранённые данные'})).toBeNull()
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    expect(screen.queryByRole('button', {name: /Редактировать опору/})).toBeNull()
    await user.click(screen.getByRole('tab', {name: 'Общие'}))
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
})

test('после сбоя записи можно продолжать правки и сохранить их', async () => {
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockRejectedValueOnce(new AggregateReloadRequiredError('Результат записи неизвестен.'))
        .mockImplementation(async (_base, draft) => [draft])
    const notice = vi.spyOn(toast, 'error').mockReturnValue('test')
    const {user} = setup(aggregateDraftApi.parse([original], original.id))
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(notice).toHaveBeenCalledWith(
            'Не удалось подтвердить сохранение. Правки остались в редакторе.',
        ),
    )
    expect(screen.queryByText(/Результат записи неизвестен/)).toBeNull()
    expect(screen.queryByRole('button', {name: 'Загрузить сохранённые данные'})).toBeNull()

    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    expect(screen.getByRole('tab', {name: 'Валы'})).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', {name: 'Общие'}))
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    await user.type(screen.getByLabelText('Название блока'), ' ещё')
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка ещё')

    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(save.mock.calls[1]?.[1].blocks[0]?.name).toBe('Блок правка ещё')
})

test('после сбоя повторное сохранение отправляет черновик при расхождении с сервером', async () => {
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockRejectedValueOnce(new AggregateReloadRequiredError('Результат записи неизвестен.'))
        .mockImplementation(async (_base, draft) => [draft])
    vi.spyOn(aggregateDraftApi, 'read').mockResolvedValue([
        {...original, blocks: [{...original.blocks[0]!, name: 'Изменено на сервере'}]},
    ])
    const notice = vi.spyOn(toast, 'error').mockReturnValue('test')
    const {user} = setup(aggregateDraftApi.parse([original], original.id))
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(notice).toHaveBeenCalled())

    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    expect(save.mock.calls[1]?.[1].blocks[0]?.name).toBe('Блок правка')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    expect(screen.getByLabelText('Название блока')).toBeEnabled()
})

test('защищает смену агрегата и закрытие окна с черновиком', async () => {
    const {user, router} = setup()
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    const closing = new Event('beforeunload', {cancelable: true})
    window.dispatchEvent(closing)
    expect(closing.defaultPrevented).toBe(true)
    void router.navigate('/database?node=unit:13')
    await user.click(await screen.findByRole('button', {name: 'Остаться'}))
    expect(router.state.location.search).toContain('unit:12')
})

test('разные вкладки сохраняются одним unit.update с повторным чтением реального API-слоя', async () => {
    const frequencyConfigurationKey = queryKeys.home.bearingHarmonicsConfiguration(original.id)
    queryClient.setQueryData(frequencyConfigurationKey, {fulcrums: [], bearings: [], catalog: []})
    let row = structuredClone(original)
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList') return parse([row])
        if (args.method === 'getMeasureRoutes' || args.method === 'getDiagnosticRoutes')
            return parse([])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: row.blocks, shafts: row.shafts, fulcrums: []},
            })
        if (args.method === 'update') {
            const data = args.data as Record<string, unknown>
            row = {
                ...row,
                name: typeof data.name === 'string' ? data.name : row.name,
                transmissions: JSON.parse(String(data.transmissions)),
            }
            return parse({id: 12})
        }
        throw Error('Неожиданный запрос')
    })
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await user.clear(screen.getByLabelText(/Ведущий элемент/))
    await user.type(screen.getByLabelText(/Ведущий элемент/), '1')
    await user.clear(screen.getByLabelText(/Ведомый элемент/))
    await user.type(screen.getByLabelText(/Ведомый элемент/), '3')
    expect(request.mock.calls.filter(([args]) => args.method !== 'getList')).toHaveLength(0)
    expect(queryClient.getQueryState(frequencyConfigurationKey)?.isInvalidated).toBe(false)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(request.mock.calls.filter(([args]) => args.method === 'update')).toHaveLength(1)
    expect(row).toMatchObject({name: 'Насос', transmissions: [{name: 'ЗП N=1/3'}]})
    expect(queryClient.getQueryState(frequencyConfigurationKey)?.isInvalidated).toBe(true)
})

test('довески добавляются в черновик и общая отмена удаляет их', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.click(screen.getByRole('button', {name: 'Добавить довесок'}))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Количество рабочих тел'))
    await user.type(screen.getByLabelText('Количество рабочих тел'), '8')
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    expect(screen.getByRole('button', {name: 'Колесо 8'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByRole('button', {name: 'Колесо 8'})).not.toBeInTheDocument()
})

test('редактирует дефект, порядок опор и активность в общем сохранении', async () => {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockRejectedValue(new Error('Недоступно'))
    // При изменении опор редактор отдельно запрашивает версию правила из того же справочника.
    vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('Справочник недоступен'))
    const unit = {
        ...original,
        fulcrums: [
            {id: 'f1', block: 'b', number: '1'},
            {id: 'f2', block: 'b', number: '2'},
        ],
        possible_defects: [
            {
                id: 'd',
                block: 'b',
                name: 'Дефект',
                diag_state_id: 10,
                fulcrums: ['f1'],
                number: '1',
                is_active: true,
                custom: 42,
            },
        ],
    }
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockImplementation(async (_base, draft) => [draft])
    const {user} = setup(unit as typeof original)
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await user.click(screen.getByRole('button', {name: 'Дефект'}))
    await user.type(screen.getByLabelText('Название дефекта'), ' правка')
    await user.click(screen.getByRole('checkbox', {name: 'Опора 2'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save.mock.calls[0]?.[1].possible_defects).toEqual([
        expect.objectContaining({custom: 42, fulcrumIds: ['f1', 'f2']}),
    ])
})

test('показывает опоры дефекта при наведении и обновляет название по выбору опор', async () => {
    const unit = {
        ...original,
        fulcrums: [
            {id: 'f1', block: 'b', number: '1'},
            {id: 'f2', block: 'b', number: '2'},
        ],
        possible_defects: [
            {
                id: 'd',
                block: 'b',
                name: 'Износ на опоре 2',
                diag_state_id: 10,
                fulcrums: ['f2'],
                is_active: true,
            },
        ],
    }
    const {user} = setup(unit as typeof original)
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    const row = screen.getByRole('button', {name: 'Износ на опоре 2'})
    await user.hover(row)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Опоры: 2')
    await user.click(row)
    expect(screen.getByLabelText('Название дефекта').tagName).toBe('TEXTAREA')
    await user.click(screen.getByRole('checkbox', {name: 'Опора 1'}))
    expect(screen.getByLabelText('Название дефекта')).toHaveValue('Износ')
    const renamed = screen.getByRole('button', {name: 'Износ'})
    await user.hover(renamed)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Опоры: 2, 1')
    await user.click(screen.getByRole('checkbox', {name: 'Опора 2'}))
    expect(screen.getByLabelText('Название дефекта')).toHaveValue('Износ на опоре 1')
})

test('карточка дефекта позволяет отменить правки без отдельной кнопки сохранения', async () => {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockRejectedValue(new Error('Недоступно'))
    const unit = {
        ...original,
        fulcrums: [{id: 'f1', block: 'b', number: '1'}],
        possible_defects: [
            {id: 'd', block: 'b', name: 'Износ', diag_state_id: 10, fulcrums: ['f1']},
        ],
    }
    const {user} = setup(unit as typeof original)
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await user.click(screen.getByRole('button', {name: 'Износ'}))
    await user.type(screen.getByLabelText('Название дефекта'), ' правка')
    await user.click(screen.getByRole('button', {name: 'Отмена дефекта'}))
    expect(screen.queryByLabelText('Название дефекта')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Износ'}))
    expect(screen.getByLabelText('Название дефекта')).toHaveValue('Износ')
    expect(screen.queryByRole('button', {name: 'Сохранить дефект'})).not.toBeInTheDocument()
})

test('сохранённый без блока дефект виден в обоих блоках по своим опорам', async () => {
    const unit = {
        ...original,
        blocks: [original.blocks[0]!, {id: 'other', name: 'Второй блок'}],
        fulcrums: [
            {id: 'f1', block: 'b', number: '1'},
            {id: 'f2', block: 'other', number: '2'},
        ],
        possible_defects: [
            {
                id: 'd',
                name: 'Общий дефект',
                diag_state_id: 10,
                fulcrums: ['f1', 'f2'],
                is_active: true,
            },
        ],
    }
    const {user} = setup(unit as typeof original)
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    expect(screen.getByRole('button', {name: 'Общий дефект'})).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Общий дефект'}))
    await user.click(screen.getByRole('checkbox', {name: 'Опора 2'}))
    await user.click(screen.getByRole('checkbox', {name: 'Опора 2'}))
    await user.click(screen.getByRole('button', {name: 'Второй блок'}))
    expect(screen.getByRole('button', {name: 'Общий дефект'})).toBeVisible()
})

test('подшипник выбирается из каталога и сохраняется в черновике', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse(
            args.iface === 'catalog'
                ? [
                      {
                          id: 1,
                          type: 'bearing',
                          name: 'Подшипники',
                          cid: null,
                          description: null,
                          is_editable_by_user: false,
                      },
                  ]
                : args.iface === 'catalog_item'
                  ? [
                        {
                            id: 9,
                            catalog_id: 1,
                            catalog_category_id: null,
                            parent_id: null,
                            path: null,
                            ciid: null,
                            order_index: 0,
                            deleted_at: null,
                            name: '6205',
                            details: {kind: 'rolling', d_in_mm: 25, d_out_mm: 52},
                        },
                        {
                            id: 10,
                            catalog_id: 1,
                            catalog_category_id: null,
                            parent_id: null,
                            path: 'Фирма/Вид',
                            ciid: null,
                            order_index: 1,
                            deleted_at: null,
                            name: 'SLIDE',
                            details: {kind: 'slide', d_shaft_mm: 0},
                        },
                    ]
                  : [],
        ),
    )
    const unit = {
        ...original,
        bearings: [{id: 99, opaque: {keep: true}}],
        fulcrums: [{id: 'f', shaft: 's', block: 'b', number: '1'}],
    }
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockImplementation(async (_base, draft) => [draft])
    const {user} = setup(unit as typeof original)
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    await user.click(screen.getByRole('button', {name: 'Добавить подшипник'}))
    await user.click(screen.getByRole('tab', {name: 'Аналоги'}))
    const analogs = within(screen.getByRole('tabpanel', {name: 'Аналоги'}))
    expect(screen.queryByRole('combobox', {name: 'Тип подшипника'})).not.toBeInTheDocument()
    expect(analogs.getByRole('tab', {name: 'Качения', selected: true})).toBeInTheDocument()
    expect(await screen.findByRole('button', {name: /6205/})).toBeInTheDocument()
    await user.click(analogs.getByRole('tab', {name: 'Скольжения'}))
    await user.click(await screen.findByRole('button', {name: /SLIDE/}))
    expect(screen.getByText('Фирма', {selector: 'dt'}).parentElement).toHaveTextContent('Фирма')
    expect(screen.getByText('Диаметр вала, мм', {selector: 'dt'}).parentElement).toHaveTextContent(
        '0',
    )
    expect(
        screen.getByText('Радиальный зазор, мкм', {selector: 'dt'}).parentElement,
    ).toHaveTextContent('—')
    await user.click(analogs.getByRole('tab', {name: 'Качения'}))
    await user.type(screen.getByLabelText('Внутренний диаметр, мм'), '26')
    expect(screen.getByText('Нет результатов')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Внутренний диаметр, мм'))
    await user.type(screen.getByLabelText('Внутренний диаметр, мм'), '25')
    await user.click(screen.getByRole('button', {name: /6205/}))
    expect(screen.getByText('Внутреннее кольцо', {selector: 'dt'}).parentElement).toHaveTextContent(
        '25',
    )
    await user.click(screen.getByRole('tab', {name: 'Выбрать подшипник'}))
    await user.click(await screen.findByRole('combobox', {name: 'Название подшипника'}))
    await user.clear(screen.getByRole('combobox', {name: 'Название подшипника'}))
    await user.type(screen.getByRole('combobox', {name: 'Название подшипника'}), '620')
    await user.click(await screen.findByRole('option', {name: /6205/}))
    expect(screen.getByText('Внутреннее кольцо', {selector: 'dt'}).parentElement).toHaveTextContent(
        '25',
    )
    expect(
        screen.queryByRole('spinbutton', {name: 'Внутренний диаметр, мм'}),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    expect(screen.getByRole('button', {name: '6205'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(
        (save.mock.calls[0]?.[1].bearings as Array<Record<string, unknown>> | undefined)?.[1]
            ?.d_shaft_mm,
    ).toBeUndefined()
    expect(save.mock.calls[0]?.[1].bearings).toEqual([
        {id: 99, opaque: {keep: true}},
        expect.objectContaining({fulcrum: 'f', catalogItemId: 9, d_in_mm: 25}),
    ])
})

test('разделы общих параметров сворачиваются независимо и сохраняют введённые данные', async () => {
    const {user} = setup()
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    await user.click(screen.getByRole('button', {name: 'Общие'}))
    expect(screen.queryByLabelText('Название блока')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Нижняя граница')).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Границы поиска оборотной частоты, Гц'}))
    expect(screen.queryByLabelText('Нижняя граница')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Первый вал')).toBeVisible()
    expect(screen.getByLabelText('Первая опора')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Общие'}))
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    expect(screen.queryByLabelText('Нижняя граница')).not.toBeInTheDocument()
})

test('передача показывает поля в порядке образца без отдельного названия', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    expect(screen.queryByLabelText(/Название передачи/)).not.toBeInTheDocument()
    expect(screen.getByText('Число зубьев / диаметр, мм')).toBeInTheDocument()
    expect(
        screen
            .getByRole('combobox', {name: /Тип передачи/})
            .compareDocumentPosition(
                screen.getByRole('combobox', {name: /Способ задания отношения/}),
            ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
})

test('карточка вала раскрывается, отменяет правку и независимо раскрывает довески', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    expect(screen.queryByLabelText('Название вала s')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Редактировать вал s'}))
    await user.clear(screen.getByLabelText('Название вала s'))
    await user.type(screen.getByLabelText('Название вала s'), 'Правка')
    expect(screen.queryByRole('button', {name: 'Добавить довесок'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Довески'}))
    expect(screen.getByRole('button', {name: 'Добавить довесок'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отменить правки вала s'}))
    await user.click(screen.getByRole('button', {name: 'Редактировать вал s'}))
    expect(screen.getByLabelText('Название вала s')).toHaveValue('Вал')
})

test('сохранение сохраняет открытый вал и обновляет исходное значение для отмены', async () => {
    vi.spyOn(aggregateDraftApi, 'save').mockImplementation(async (_base, draft) => [
        structuredClone(draft),
    ])
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Редактировать вал s'}))
    await user.clear(screen.getByLabelText('Название вала s'))
    await user.type(screen.getByLabelText('Название вала s'), 'Сохранённый вал')
    await user.click(screen.getByRole('button', {name: 'Довески'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(screen.getByLabelText('Название вала s')).toHaveValue('Сохранённый вал')
    expect(screen.getByRole('button', {name: 'Добавить довесок'})).toBeVisible()
    await user.clear(screen.getByLabelText('Название вала s'))
    await user.type(screen.getByLabelText('Название вала s'), 'Временное имя')
    await user.click(screen.getByRole('button', {name: 'Отменить правки вала s'}))
    await user.click(screen.getByRole('button', {name: 'Редактировать вал s'}))
    expect(screen.getByLabelText('Название вала s')).toHaveValue('Сохранённый вал')
})

test('числовые поля общих настроек различают целые и дробные значения и блокируют буквы', async () => {
    const unit = {
        ...original,
        blocks: [{...original.blocks[0]!, maxVibration: '7.1', lowerBound: '46', upperBound: '50'}],
    }
    const {user} = setup(aggregateDraftApi.parse([unit], unit.id))
    for (const label of ['Номер блока', 'Межремонтный период, час', 'Первый вал', 'Первая опора']) {
        const input = screen.getByLabelText(label)
        expect(input).toHaveAttribute('type', 'number')
        expect(input).toHaveAttribute('step', '1')
        await user.clear(input)
        await user.type(input, '12abcеe')
        expect(input).toHaveValue(12)
        await user.paste('3.5')
        expect(input).toHaveValue(12)
    }
    for (const [label, expected] of [
        ['Нижняя граница', 46],
        ['Верхняя граница', 50],
    ] as const) {
        const input = screen.getByLabelText(label)
        expect(input).toHaveValue(expected)
        expect(input).toHaveAttribute('step', '0.1')
        await user.clear(input)
        await user.type(input, '7.1abcеe')
        expect(input).toHaveValue(7.1)
        await user.paste('oops')
        expect(input).toHaveValue(7.1)
    }
    await user.type(screen.getByLabelText('Название блока'), ' текст')
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок текст')
})

test('виброскорость допускает ручной ввод и выбор из таблицы для текущего блока', async () => {
    const {user} = setup(original)
    const field = screen.getByRole('textbox', {name: 'Макс. виброскорость, мм/с'})
    expect(field).toHaveValue('0')
    await user.clear(field)
    await user.type(field, '7,1abcеe')
    expect(field).toHaveValue('7,1')
    await user.paste('oops')
    expect(field).toHaveValue('7,1')
    const open = screen.getByRole('button', {name: 'Выбрать предельную виброскорость'})
    await user.click(open)
    const dialog = within(screen.getByRole('dialog', {name: /Предельная виброскорость/}))
    expect(dialog.getAllByRole('button', {name: /мм\/с/})).toHaveLength(16)
    await user.keyboard('{Escape}')
    expect(field).toHaveValue('7,1')
    await user.click(open)
    await user.click(screen.getByRole('button', {name: /Средние машины.*Хорошее.*0,45 мм\/с/}))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(field).toHaveValue('0,45')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.getByLabelText('Макс. виброскорость, мм/с')).toHaveValue('0')
})

test('параметры передачи принимают десятые, прямое отношение сохраняет введённую точность', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    for (const input of [
        screen.getByLabelText(/Ведущий элемент/),
        screen.getByLabelText(/Ведомый элемент/),
    ]) {
        expect(input).toHaveAttribute('type', 'number')
        expect(input).toHaveAttribute('step', '0.1')
        await user.clear(input)
        await user.type(input, '12.3abcеe')
        expect(input).toHaveValue(12.3)
    }
    await user.click(screen.getByRole('combobox', {name: /Способ задания отношения/}))
    await user.click(screen.getByRole('option', {name: 'Задается непосредственно'}))
    const ratio = screen.getByLabelText(/Передаточное отношение/)
    expect(ratio).toHaveAttribute('step', 'any')
    await user.clear(ratio)
    await user.type(ratio, '0.000125abc')
    expect(ratio).toHaveValue(0.000125)
    expect(ratio).toBeValid()
})

test('незаполненная передача предупреждает при смене вкладки через URL и сохраняется с введёнными значениями', async () => {
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockImplementation(async (_base, draft) => [draft])
    const warning = vi.spyOn(toast, 'warning').mockReturnValue('test')
    const {user, router} = setup()
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await user.clear(screen.getByLabelText(/Ведущий элемент/))
    await user.type(screen.getByLabelText(/Ведущий элемент/), '0')
    await user.clear(screen.getByLabelText(/Ведомый элемент/))
    await user.type(screen.getByLabelText(/Ведомый элемент/), '4')

    await act(() => router.navigate('/database?node=unit%3A12&dbTab=shafts'))
    expect(screen.getByRole('tab', {name: 'Валы'})).toHaveAttribute('aria-selected', 'true')
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('Проверьте параметры передачи'))

    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(save.mock.calls[0]?.[1].transmissions[0]).toMatchObject({
        drivingElement: '0',
        drivenElement: '4',
        ratio: '',
    })
})

test('галочка передачи сворачивает карточку в черновике, повторное открытие и отмена возвращают значения', async () => {
    const save = vi
        .spyOn(aggregateDraftApi, 'save')
        .mockImplementation(async (_base, draft) => [draft])
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await user.clear(screen.getByLabelText(/Ведущий элемент/))
    await user.type(screen.getByLabelText(/Ведущий элемент/), '12.3')
    await user.clear(screen.getByLabelText(/Ведомый элемент/))
    await user.type(screen.getByLabelText(/Ведомый элемент/), '2')
    await user.click(screen.getByRole('button', {name: 'Подтвердить передачу'}))
    expect(screen.queryByLabelText(/Ведущий элемент/)).not.toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
    expect(screen.getByRole('button', {name: /Удалить передачу/})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: /Редактировать передачу/}))
    await user.clear(screen.getByLabelText(/Ведущий элемент/))
    await user.type(screen.getByLabelText(/Ведущий элемент/), '99')
    await user.click(screen.getByRole('button', {name: 'Отменить правки передачи'}))
    await user.click(screen.getByRole('button', {name: /Редактировать передачу/}))
    expect(screen.getByLabelText(/Ведущий элемент/)).toHaveValue(12.3)
    await user.click(screen.getByRole('button', {name: 'Подтвердить передачу'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save.mock.calls[0]?.[1].transmissions[0]).toMatchObject({
        drivingElement: '12.3',
        drivenElement: '2',
    })
})

test('название довеска обновляется в диалоге по параметрам колеса, молотков и якоря', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Редактировать вал s'}))
    await user.click(screen.getByRole('button', {name: 'Довески'}))
    await user.click(screen.getByRole('button', {name: 'Добавить довесок'}))
    await user.clear(screen.getByLabelText('Количество рабочих тел'))
    await user.type(screen.getByLabelText('Количество рабочих тел'), '8')
    expect(screen.getByRole('heading', {name: 'Колесо 8'})).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', {name: 'Тип довеска'}))
    await user.click(screen.getByRole('option', {name: 'Молотки'}))
    await user.clear(screen.getByLabelText('Количество рабочих тел'))
    await user.type(screen.getByLabelText('Количество рабочих тел'), '12')
    expect(screen.getByRole('heading', {name: 'Молотки 12'})).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', {name: 'Тип довеска'}))
    await user.click(screen.getByRole('option', {name: 'Якорь'}))
    await user.clear(screen.getByLabelText('Число щеток'))
    await user.type(screen.getByLabelText('Число щеток'), '4')
    await user.clear(screen.getByLabelText('Число пазов статора'))
    await user.type(screen.getByLabelText('Число пазов статора'), '24')
    expect(screen.getByRole('heading', {name: 'Якорь 4/24'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    expect(screen.getByRole('button', {name: 'Якорь 4/24'})).toBeInTheDocument()
})

async function openFulcrums(user: ReturnType<typeof userEvent.setup>) {
    for (const card of screen.queryAllByRole('button', {name: /Редактировать опору/}))
        await user.click(card)
    for (const label of ['Чувствительность датчиков', 'Подшипники'])
        for (const section of screen.queryAllByRole('button', {name: label, expanded: false}))
            await user.click(section)
}
test('карточка опоры подтверждается галочкой, раскрывается и отменяет текущие правки', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await user.click(screen.getByRole('button', {name: 'Добавить опору'}))
    const name = screen.getByLabelText(/Название опоры/)
    const shaft = screen.getByRole('combobox', {name: /Вал опоры/})
    expect(name).toHaveValue('Опора 1')
    expect(name.compareDocumentPosition(shaft) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await user.clear(name)
    await user.type(name, 'Тестовая')
    expect(screen.queryByLabelText(/Вертикальная чувствительность/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Чувствительность датчиков'}))
    await user.type(screen.getByLabelText(/Вертикальная чувствительность/), '2')
    await user.click(screen.getByRole('button', {name: 'Подтвердить опору'}))
    expect(screen.queryByLabelText(/Название опоры/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: /Удалить опору/})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: /Редактировать опору/}))
    await user.type(screen.getByLabelText(/Название опоры/), ' правка')
    await user.click(screen.getByRole('button', {name: 'Отменить правки опоры'}))
    await user.click(screen.getByRole('button', {name: /Редактировать опору/}))
    expect(screen.getByLabelText(/Название опоры/)).toHaveValue('Тестовая')
})

test('чувствительность датчиков вводится числами с шагом один', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await user.click(screen.getByRole('button', {name: 'Добавить опору'}))
    await user.click(screen.getByRole('button', {name: 'Чувствительность датчиков'}))
    for (const label of ['Вертикальная', 'Горизонтальная', 'Осевая']) {
        const input = screen.getByLabelText(new RegExp(`${label} чувствительность`))
        expect(input).toHaveAttribute('type', 'number')
        expect(input).toHaveAttribute('step', '1')
        await user.clear(input)
        await user.type(input, '12.5abc')
        expect(input).toHaveValue(12.5)
    }
})

test('новый блок получает свободные номера после правок в другом блоке', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('button', {name: 'Добавить блок'}))
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок 2')
    await user.click(screen.getByRole('button', {name: 'Блок'}))
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Добавить вал'}))
    await user.click(screen.getByRole('button', {name: /Подтвердить вал/}))
    await user.click(screen.getByRole('button', {name: 'Блок 2'}))
    await user.click(screen.getByRole('button', {name: 'Добавить вал'}))
    expect(screen.getByLabelText(/Название вала sh/)).toHaveValue('Вал 3')
    expect(screen.queryByText('Номер вала уже используется.')).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Общие'}))
    expect(screen.getByLabelText('Первый вал')).toHaveValue(3)
    expect(screen.getByLabelText('Первая опора')).toHaveValue(3)
})

test('в сохранённом пустом блоке с занятым началом добавляется вал со свободными номерами', async () => {
    const unit = {
        ...original,
        blocks: [
            ...original.blocks,
            {id: 'other', name: 'Другой блок', first_shaft: '1', first_fulcrum: '1'},
        ],
        fulcrums: [{id: 'f1', block: 'b', shaft: 's', number: '1'}],
    }
    const {user} = setup(unit)
    await user.click(screen.getByRole('button', {name: 'Другой блок'}))
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Добавить вал'}))
    expect(screen.getByLabelText(/Название вала sh/)).toHaveValue('Вал 2')
    await user.click(screen.getByRole('tab', {name: 'Общие'}))
    expect(screen.getByLabelText('Первый вал')).toHaveValue(2)
    expect(screen.getByLabelText('Первая опора')).toHaveValue(2)
})

test('вручную заданное начало пустого сохранённого блока передаётся в API', async () => {
    const save = vi.spyOn(aggregateDraftApi, 'save').mockRejectedValue(Error('Отказ API'))
    const unit = {
        ...original,
        blocks: [
            ...original.blocks,
            {id: 'other', name: 'Другой блок', first_shaft: '2', first_fulcrum: '3'},
        ],
    }
    const {user} = setup(unit)
    await user.click(screen.getByRole('button', {name: 'Другой блок'}))
    const input = screen.getByLabelText('Первый вал')
    await user.clear(input)
    await user.type(input, '1')
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Добавить вал'}))
    expect(screen.getByLabelText(/Название вала sh/)).toHaveValue('Вал 1')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(save).toHaveBeenCalled())
    expect(save.mock.calls[0]?.[1].shafts.at(-1)?.number).toBe('1')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Отказ API'))
})

test('сохраняет раскрытые и закрытые разделы при переключении вкладок блока', async () => {
    const {user} = setup()
    await user.click(screen.getByRole('button', {name: 'Общие'}))
    expect(screen.getByRole('button', {name: 'Общие'})).toHaveAttribute('data-state', 'closed')
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Редактировать вал s'}))
    await user.click(screen.getByRole('button', {name: 'Довески'}))
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    expect(screen.getByRole('button', {name: 'Довески'})).toHaveAttribute('data-state', 'open')
    await user.click(screen.getByRole('tab', {name: 'Общие'}))
    expect(screen.getByRole('button', {name: 'Общие'})).toHaveAttribute('data-state', 'closed')
})

test('сохраняет раскрытие вала и опоры при смене блока', async () => {
    const unit = {
        ...original,
        blocks: [...original.blocks, {id: 'b2', name: 'Блок 2'}],
        fulcrums: [{id: 'f', shaft: 's', number: '1'}],
    }
    const {user} = setup(unit)
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Редактировать вал s'}))
    await user.click(screen.getByRole('button', {name: 'Довески'}))
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await user.click(screen.getByRole('button', {name: 'Редактировать опору f'}))
    await user.click(screen.getByRole('button', {name: 'Подшипники'}))
    await user.click(screen.getByRole('button', {name: 'Блок 2'}))
    await user.click(screen.getByRole('button', {name: /^Блок$/}))
    expect(screen.getByRole('button', {name: 'Подшипники'})).toHaveAttribute('data-state', 'open')
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    expect(screen.getByRole('button', {name: 'Довески'})).toHaveAttribute('data-state', 'open')
})

test('показывает опору перед связанным валом в списке дефекта', async () => {
    const unit = {
        ...original,
        fulcrums: [{id: 'f', shaft: 's', number: '1'}],
        possible_defects: [{id: 'd', block: 'b', name: 'Дефект', fulcrums: ['f']}],
    }
    const {user} = setup(unit)
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await user.click(screen.getByRole('button', {name: 'Дефект'}))
    expect(screen.getByText('Опора 1: вал 1')).toBeVisible()
})

test('проверяет только выбранный рабочий блок в текущем черновике и сбрасывает предыдущий результат', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method !== apiMethods.validateConfiguration) return parse([])
        const {blockId} = args.data as {blockId: string}
        return parse({
            contractVersion: 2,
            status: 'incomplete',
            validationComplete: false,
            blockId,
            issues: [],
            warnings: [],
            unchecked: ['Проверялся ' + blockId],
        })
    })
    const {user} = setup({...original, blocks: [...original.blocks, {id: 'b2', name: 'Насос'}]})
    await user.click(screen.getByRole('button', {name: 'Насос'}))
    await user.type(screen.getByLabelText('Название блока'), ' 2')
    expect(screen.queryByRole('tab', {name: 'Рисунки'})).not.toBeInTheDocument()
    const checkButton = () => screen.getByRole('button', {name: 'Проверка конфигурации'})
    await user.click(checkButton())
    const dialog = await screen.findByRole('dialog', {
        name: 'Результаты проверки конфигурации блока',
    })
    expect(within(dialog).getByText('Проверялся b2')).toBeVisible()
    expect(dialog).toHaveTextContent('Проверка неполная.')
    expect(dialog).not.toHaveTextContent('Проверен выбранный блок')
    expect(request.mock.lastCall?.[0]).toMatchObject({
        method: apiMethods.validateConfiguration,
        data: {
            strict: true,
            blockId: 'b2',
            unit: {blocks: [{id: 'b'}, {id: 'b2', name: 'Насос 2'}]},
        },
    })
    const name = screen.getByLabelText('Название блока')
    await user.type(name, 'а')
    expect(dialog).toBeVisible()
    await user.click(checkButton())
    expect(dialog).not.toBeInTheDocument()
    expect(await screen.findByText('Проверялся b2')).toBeVisible()
    await user.keyboard('{Escape}')
    expect(screen.queryByText('Проверялся b2')).not.toBeInTheDocument()
    await waitFor(() => expect(checkButton()).toHaveFocus())
    expect(screen.getByLabelText('Название блока')).toHaveValue('Насос 2а')
    await user.click(screen.getByRole('button', {name: 'Блок'}))
    expect(screen.queryByText('Проверялся b2')).not.toBeInTheDocument()
    await user.click(checkButton())
    expect(await screen.findByText('Проверялся b')).toBeVisible()
    expect(request.mock.calls.some(([r]) => r.method === apiMethods.update)).toBe(false)
})

test('довесок берёт тип блока, меняет его с якорем и отменяет изменения вместе с ним', async () => {
    const {user} = setup({
        ...original,
        blocks: [{...original.blocks[0]!, type: 1}],
    })
    const click = (name: string) => user.click(screen.getByRole('button', {name}))
    const choose = async (name: string, option: string) => {
        await user.click(screen.getByRole('combobox', {name}))
        await user.click(screen.getByRole('option', {name: option}))
    }
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await click('Редактировать вал s')
    await click('Довески')
    await click('Добавить довесок')
    expect(screen.getByLabelText('Количество рабочих тел')).toHaveValue(1)
    await choose('Тип довеска', 'Якорь')
    expect(screen.getByLabelText('Число стержней белки')).toHaveValue(0)
    await choose('Тип двигателя', 'Двигатель синхронный')
    expect(screen.getByLabelText('Число зубцов ротора')).toHaveValue(0)
    await click('Применить')
    await click('Якорь 1/0')
    expect(screen.getByRole('combobox', {name: 'Тип довеска'})).toBeDisabled()
    await choose('Тип двигателя', 'Двигатель асинхронный')
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('tab', {name: 'Общие'}))
    const type = () => screen.getByRole('combobox', {name: 'Тип блока'})
    expect(type()).toHaveTextContent('Двигатель синхронный')
    await click('Отмена')
    expect(type()).toHaveTextContent('Двигатель асинхронный')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
})
