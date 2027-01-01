import {QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, renderHook, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi} from '@/entities/aggregate'
import {ApiResponseError, apiIfaces, apiMethods, queryClient, queryKeys} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {fromStandard, toStandard} from '../api/standard-draft'
import {useAggregateEditorDraft} from '../hooks/useAggregateEditorDraft'
import {AggregateEditor} from '../ui/AggregateEditor'
import {editorCard} from './fixtures/etalon-editor'
import {processorGraph, processorRule} from './fixtures/processor-choices'
import {mockDefectApi, unit} from './fixtures/working-defects'

const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    routers.splice(0).forEach((router) => router.dispose())
    vi.restoreAllMocks()
    queryClient.clear()
})

const button = (name: string) => screen.getByRole('button', {name})
const check = (name: string) => screen.getByRole('checkbox', {name})
const names = () =>
    screen
        .getAllByRole('button', {name: /^Переместить дефект /})
        .map((row) => row.getAttribute('aria-label')?.slice('Переместить дефект '.length))
function setup(initial?: Parameters<typeof mockDefectApi>[0]) {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    for (const kind of ['success', 'warning', 'error'] as const)
        vi.spyOn(toast, kind).mockReturnValue('test')
    const api = mockDefectApi(initial)
    const user = userEvent.setup()
    const click = (name: string) => user.click(button(name))
    async function open() {
        const original = aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12)
        const router = createMemoryRouter([
            {path: '/', element: <AggregateEditor original={original} />},
        ])
        routers.push(router)
        const {unmount} = render(
            <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
            </QueryClientProvider>,
        )
        await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
        return {original, unmount}
    }
    const choose = async (action: string, ...items: string[]) => {
        await click(action)
        const dialog = within(screen.getByRole('dialog', {name: 'Выберите процессор'}))
        for (const name of items)
            await user.click(
                await dialog.findByRole('checkbox', {name: new RegExp('^' + name + ' ·')}),
            )
        await user.click(dialog.getByRole('button', {name: 'Сохранить'}))
    }
    return {user, click, open, choose, ...api}
}

test('при открытии различает варианты одной карточки, порядок опор муфты и процессор без карточки', async () => {
    const {open, graph, request, click, user} = setup({...unit, possible_defects: []})
    Object.assign(
        graph,
        processorGraph(
            [
                processorRule(68, 'Износ'),
                processorRule(14, 'Износ', 1),
                {...processorRule(2, 'Дисбаланс'), targetNumber: 1},
                processorRule(29, 'Муфта', 0, 2),
            ],
            [
                [10, [68, 14]],
                [11, []],
                [12, [29]],
            ],
        ),
    )
    const first = await open()
    await click('Добавить дефект')
    const dialog = within(screen.getByRole('dialog', {name: 'Выберите процессор'}))
    for (const id of [29, 14, 68, 2])
        await user.click(
            await dialog.findByRole('checkbox', {name: new RegExp('правило №' + id + '\\b')}),
        )
    await user.click(dialog.getByRole('button', {name: 'Сохранить'}))
    await user.click(check('Опора 2'))
    await user.click(check('Опора 1'))
    for (const [name, n] of [
        ['Износ', 2],
        ['Износ', 1],
        ['Дисбаланс', 1],
    ] as const) {
        await user.click(screen.getAllByRole('button', {name})[0]!)
        await user.click(check('Опора ' + n))
    }
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const data = request.mock.calls.find(([a]) => a.method === apiMethods.update)![0]
        .data as Record<string, unknown>
    const sent = JSON.parse(String(data.possible_defects))
    expect(data.expectedGraphSha256).toBe(graph.semanticSha256)
    expect(sent).toMatchObject([
        {diag_state_id: 12, selectedProcessorSourceId: 29, fulcrumIds: ['f2', 'f1']},
        {diag_state_id: 10, selectedProcessorSourceId: 14, fulcrumIds: ['f2']},
        {diag_state_id: 10, selectedProcessorSourceId: 68, fulcrumIds: ['f1']},
        {selectedProcessorSourceId: 2, fulcrumIds: ['f1'], number: '1'},
    ])
    expect(sent[3]).not.toHaveProperty('diag_state_id')
    first.unmount()
    const {original} = await open()
    expect(original.possible_defects).toMatchObject([
        {processorSourceId: 29, fulcrumIds: ['f2', 'f1']},
        {processorSourceId: 14, diag_state_id: 10},
        {processorSourceId: 68, diag_state_id: 10},
        {processorSourceId: 2},
    ])
    await click('Сменить процессор: Износ на опоре 2')
    expect(await screen.findByRole('checkbox', {name: /правило №14 · элемент 2/})).toBeChecked()
    expect(screen.getByRole('checkbox', {name: /правило №68 · элемент 1/})).not.toBeChecked()
    await user.click(screen.getByRole('checkbox', {name: /правило №68 · элемент 1/}))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'Отмена'}))
    await click('Сменить процессор: Износ на опоре 2')
    expect(await screen.findByRole('checkbox', {name: /правило №14 · элемент 2/})).toBeChecked()
    expect(request.mock.calls.filter(([a]) => a.method === apiMethods.update)).toHaveLength(1)
})

test('первая карточка фиксирует версию при выборе и сохраняет правки после смены справочника', async () => {
    const {open, choose, click, request, user, graph} = setup({...unit, possible_defects: []})
    const transport = request.getMockImplementation()!
    const selected = 'C'.repeat(64)
    graph.semanticSha256 = selected
    let active = selected
    request.mockImplementation(async (args, parse) => {
        if (
            args.method === apiMethods.update &&
            (args.data as Record<string, unknown>).expectedGraphSha256 !== active
        )
            throw new ApiResponseError('ASSIGNMENT_GRAPH_STALE')
        return transport(args, parse)
    })
    await open()
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.getReferenceDefects)).toBe(
        false,
    )
    await choose('Добавить дефект', 'Перекос')
    await user.click(check('Опора 2'))
    await user.click(check('Опора 1'))
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.getReferenceDefects)).toBe(true)
    active = 'D'.repeat(64)
    graph.semanticSha256 = active
    await click('Сохранить')
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/верси.+правил/i)),
    )
    const update = request.mock.calls.find(([a]) => a.method === apiMethods.update)![0]
    expect(update.data).toMatchObject({expectedGraphSha256: selected})
    await waitFor(() =>
        expect(queryClient.getQueryData(queryKeys.catalogs.processorChoices)).toMatchObject({
            semanticSha256: active,
        }),
    )
    expect(request.mock.calls.filter(([a]) => a.method === apiMethods.update)).toHaveLength(1)
    expect(check('Опора 2').closest('label')).toHaveTextContent(/^1Опора 2/)
    expect(check('Опора 1').closest('label')).toHaveTextContent(/^2Опора 1/)
    expect(button('Сохранить')).toBeEnabled()
    await click('Удалить дефект Перекос')
    await click('Удалить')
    await choose('Добавить дефект', 'Перекос')
    await user.click(check('Опора 2'))
    await user.click(check('Опора 1'))
    await click('Сохранить')
    await waitFor(() =>
        expect(request.mock.calls.filter(([a]) => a.method === apiMethods.update)).toHaveLength(2),
    )
    expect(
        request.mock.calls.filter(([a]) => a.method === apiMethods.update).at(-1)?.[0].data,
    ).toMatchObject({expectedGraphSha256: active})
})

test('в R13 версия меняется только после снятия последнего нового назначения', async () => {
    const details = editorCard()
    const original = fromStandard(details)
    const images = details.snapshot.images
    const {result} = renderHook(
        () => useAggregateEditorDraft(original, {nodeId: 'unit:standard:20', details, images}),
        {
            wrapper: ({children}) => (
                <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
            ),
        },
    )
    const first = 'A'.repeat(64)
    const next = 'B'.repeat(64)
    const choose = (ids: string[], version?: string) =>
        act(() => {
            if (version) result.current.assignmentVersion.capture(10, version)
            result.current.change({
                ...original,
                possible_defects: ids.map((id) => ({
                    id,
                    block: 'b',
                    diag_state_id: 10,
                    selectedProcessorSourceId: 5,
                    fulcrumIds: ['f1'],
                })),
            })
        })
    const expectedVersion = async () => {
        const draft = await result.current.assignmentVersion.prepare(result.current.draft)
        return toStandard(details, draft, images).expectedGraphSha256
    }
    choose(['d1', 'd2'], first)
    choose(['d2'])
    choose(['d2', 'd3'], next)
    expect(await expectedVersion()).toBe(first)
    choose([])
    choose(['d4'], next)
    expect(await expectedVersion()).toBe(next)
})

test('при устаревшей версии отправляет исходную версию и оставляет ввод оператора', async () => {
    const sha = 'A'.repeat(64)
    const original = {...unit, sourceProcessorPicker: {graphSha256: sha}}
    const {open, click, request, refuse, user} = setup(original)
    await open()
    await click('Износ')
    await user.type(screen.getByLabelText('Название дефекта'), ' кольца')
    refuse('ASSIGNMENT_GRAPH_STALE')
    await click('Сохранить')
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/верси.+правил/i)),
    )
    expect(screen.getByLabelText('Название дефекта')).toHaveValue('Износ кольца')
    expect(button('Сохранить')).toBeEnabled()
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.update)?.[0].data,
    ).toMatchObject({expectedGraphSha256: sha})
})

test('запись из справочника передаёт опоры в порядке выбора и допускает исправление после отказа', async () => {
    const {open, choose, click, refuse, user, request} = setup()
    const first = await open()
    const configuration = queryKeys.home.concreteConfiguration(unit.id)
    queryClient.setQueryData(configuration, {old: true})
    await choose('Добавить дефект', 'Перекос')
    await user.click(check('Опора 2'))
    refuse('ASSIGNMENT_FULCRUM_COUNT: id expected=2 actual=1 ids=f2')
    await click('Сохранить')
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/опор.+2.+1/i)),
    )
    expect(check('Опора 2')).toBeChecked()
    expect(queryClient.getQueryState(configuration)?.isInvalidated).toBe(false)
    await user.click(check('Опора 1'))
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(queryClient.getQueryState(configuration)?.isInvalidated).toBe(true)
    const [update] = request.mock.calls
        .filter(([args]) => args.iface === apiIfaces.unit && args.method === apiMethods.update)
        .at(-1)!
    const data = update.data as Record<string, unknown>
    const sent = JSON.parse(String(data.possible_defects))
    expect(data).not.toHaveProperty('linkScope')
    expect(data).not.toHaveProperty('dies_editable_diagnostic_states')
    expect(sent.at(-1)).toEqual({
        id: expect.any(String),
        block: 'a',
        diag_state_id: 11,
        selectedProcessorSourceId: 42,
        name: 'Перекос',
        number: '1',
        is_active: true,
        fulcrumIds: ['f2', 'f1'],
    })
    const {selectedProcessorSourceId: _choice, ...fields} = sent.at(-1)
    const resolved = {
        ...fields,
        nativeWorkingDsId: sent.at(-1).id,
        processorSourceId: 42,
        processorSourceSha256: 'B'.repeat(64),
    }
    expect(queryClient.getQueryData(queryKeys.database.aggregate(unit.id))).toMatchObject([
        {possible_defects: [...unit.possible_defects, resolved]},
    ])
    first.unmount()
    expect((await open()).original.possible_defects).toEqual([...unit.possible_defects, resolved])
})

test('после конфликта назначений отмена перечитывает агрегат для следующей правки', async () => {
    const {open, click, user, removeOnServer} = setup()
    await open()
    await click('Износ')
    await user.type(screen.getByLabelText('Название дефекта'), ' кольца')
    await removeOnServer()
    await click('Сохранить')
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/назначения.+изменились/i)),
    )
    expect(names()).toContain('Износ кольца')
    await click('Отмена')
    await waitFor(() => expect(names()).toEqual(['Общий']))
    await click('Общий')
    await user.type(screen.getByLabelText('Название дефекта'), ' 2')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(names()).toEqual(['Общий 2'])
})

test('отмена каждой новой записи из нескольких выбранных процессоров убирает её из черновика', async () => {
    const {open, choose, click} = setup()
    await open()
    await choose('Добавить дефект', 'Перекос', 'Трещина на опорной раме')
    expect(names()).toEqual(['Износ', 'Общий', 'Перекос', 'Трещина на опорной раме'])
    await click('Отмена дефекта')
    expect(names()).toEqual(['Износ', 'Общий', 'Трещина на опорной раме'])
    await click('Трещина на опорной раме')
    await click('Отмена дефекта')
    expect(names()).toEqual(['Износ', 'Общий'])
    expect(button('Сохранить')).toBeDisabled()
})

test('после добавления отмена следующей правки прежней строки сохраняет её уже введённое имя', async () => {
    const {open, choose, click, user} = setup()
    await open()
    await click('Износ')
    await user.type(screen.getByLabelText('Название дефекта'), ' кольца')
    await choose('Добавить дефект', 'Перекос')
    await click('Износ кольца')
    await user.type(screen.getByLabelText('Название дефекта'), ' 2')
    await click('Отмена дефекта')
    expect(names()).toEqual(['Износ кольца', 'Перекос', 'Общий'])
})

test('при замене проверяет новое правило, сохраняя служебные поля назначения для записи', async () => {
    const assignment = {
        nativeWorkingDsId: 'first',
        processorSourceId: 29,
        processorSourceSha256: 'A'.repeat(64),
    }
    const {open, choose, click, request, graph} = setup({
        ...unit,
        possible_defects: [
            {...unit.possible_defects[0]!, ...assignment},
            ...unit.possible_defects.slice(1),
        ],
    })
    graph.semanticSha256 = assignment.processorSourceSha256
    graph.states[0]!.sourceId = 29
    graph.cardRules[0]!.sourceIds = [29]
    await open()
    await click('Износ')
    await choose('Сменить процессор: Износ', 'Перекос')
    await click('Общий')
    await waitFor(() => expect(toast.warning).toHaveBeenCalled())
    expect(toast.warning).toHaveBeenCalledWith(expect.stringMatching(/нужно 2 опоры, выбрано 1/))
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const update = request.mock.calls.find(([a]) => a.method === apiMethods.update)![0]
    const data = update.data as {possible_defects: string}
    expect(JSON.parse(data.possible_defects)).toContainEqual(
        expect.objectContaining({
            ...assignment,
            selectedProcessorSourceId: 42,
            diag_state_id: 11,
            fulcrumIds: ['f2'],
        }),
    )
})

test('замена на правило без карточки снимает прежнюю ссылку и передаёт серверу исходные маркеры', async () => {
    const markers = {
        nativeWorkingDsId: 'first',
        processorSourceId: 41,
        processorSourceSha256: 'B'.repeat(64),
    }
    const {open, choose, click, request, graph} = setup({
        ...unit,
        possible_defects: [{...unit.possible_defects[0]!, ...markers}],
    })
    graph.states.push(processorRule(2, 'Дисбаланс'))
    graph.totalCount++
    const first = await open()
    await choose('Сменить процессор: Износ', 'Дисбаланс')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const data = request.mock.calls.find(([a]) => a.method === apiMethods.update)![0]
        .data as Record<string, unknown>
    const [sent] = JSON.parse(String(data.possible_defects))
    expect(sent).not.toHaveProperty('diag_state_id')
    expect(sent).toMatchObject({...markers, selectedProcessorSourceId: 2, fulcrumIds: ['f2']})
    first.unmount()
    const {original} = await open()
    expect(original.possible_defects).toMatchObject([
        {...markers, processorSourceId: 2, fulcrumIds: ['f2']},
    ])
    expect(original.possible_defects).not.toHaveProperty('0.diag_state_id')
    expect(original.possible_defects).not.toHaveProperty('0.selectedProcessorSourceId')
    await click('Сменить процессор: Дисбаланс на опоре 2')
    expect(await screen.findByRole('checkbox', {name: /Дисбаланс · правило №2/})).toBeChecked()
})

test('при замене сохраняется полное имя процессора с упоминанием опорной рамы', async () => {
    const {open, choose, click} = setup()
    await open()
    await click('Износ')
    await choose('Сменить процессор: Износ', 'Трещина на опорной раме')
    expect(screen.getByLabelText('Название дефекта')).toHaveValue(
        'Трещина на опорной раме на опоре 2',
    )
    await click('Отмена дефекта')
    expect(button('Сохранить')).toBeDisabled()
})

test('при отсутствии старого процессора в справочнике можно сразу выбрать существующий', async () => {
    const {open, click, user, request} = setup()
    const transport = request.getMockImplementation()!
    const sha = 'B'.repeat(64)
    request.mockImplementation(async (args, parse) => {
        if (args.method !== apiMethods.getReferenceDefectCardRules) return transport(args, parse)
        const {catalogItemId} = args.data as {catalogItemId: number}
        if (catalogItemId !== 11) throw new ApiResponseError('Старая карточка удалена')
        return parse({
            contractVersion: 1,
            catalogItemId,
            catalogCard: {},
            linkOrigin: 'explicit',
            sourceIds: [29],
            graphSemanticSha256: sha,
            shaParityVerified: true,
            rules: [{sourceId: 29, name: 'Перекос'}],
        })
    })
    const first = await open()
    await click('Насос')
    await click('Нагрев')
    await click('Сменить процессор: Нагрев')
    const dialog = within(screen.getByRole('dialog'))
    expect(await dialog.findByRole('checkbox', {name: /^Перекос ·/})).not.toBeChecked()
    expect(dialog.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await user.click(dialog.getByRole('checkbox', {name: /^Перекос ·/}))
    await user.click(dialog.getByRole('button', {name: 'Сохранить'}))
    expect(names()).toEqual(['Перекос на опоре 1', 'Общий', 'Старый'])
    expect(check('Активный дефект Перекос на опоре 1')).not.toBeChecked()
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.update)?.[0].data,
    ).toMatchObject({expectedGraphSha256: sha})
    first.unmount()
    expect((await open()).original.possible_defects).toEqual([
        unit.possible_defects[0],
        {
            ...unit.possible_defects[1],
            name: 'Перекос на опоре 1',
            diag_state_id: 11,
            nativeWorkingDsId: 'other',
            processorSourceId: 42,
            processorSourceSha256: sha,
        },
        ...unit.possible_defects.slice(2),
    ])
})

test('два блока сохраняют владельцев, порядок, чужие опоры и старые записи после отказа и повтора', async () => {
    const {open, click, user, choose, refuse} = setup()
    const first = await open()
    expect(names()).toEqual(['Износ', 'Общий'])
    await click('Износ')
    await choose('Добавить дефект', 'Перекос')
    await user.click(check('Опора 2'))
    await user.click(check('Опора 1'))
    await user.click(check('Активный дефект Перекос'))
    fireEvent.keyDown(button('Переместить дефект Перекос'), {key: 'ArrowUp'})
    expect(names()).toEqual(['Перекос', 'Износ', 'Общий'])
    await choose('Сменить процессор: Перекос', 'Износ')
    await user.type(screen.getByLabelText('Название дефекта'), ' вала')
    await click('Насос')
    expect(names()).toEqual(['Нагрев', 'Общий', 'Старый'])
    await click('Общий')
    expect(check('Опора 1')).toBeChecked()
    expect(check('Опора 2')).toBeChecked()
    refuse()
    await click('Сохранить')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Сервер отклонил запись'))
    await click('Мотор')
    expect(check('Активный дефект Износ вала')).not.toBeChecked()
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(button('Сохранить')).toBeDisabled()
    first.unmount()
    const second = await open()
    expect(second.original.possible_defects).toEqual([
        {
            id: expect.any(String),
            nativeWorkingDsId: expect.any(String),
            processorSourceId: 41,
            processorSourceSha256: 'B'.repeat(64),
            name: 'Износ вала',
            diag_state_id: 10,
            is_active: false,
            number: '1',
            block: 'a',
            fulcrumIds: ['f2', 'f1'],
        },
        ...unit.possible_defects,
    ])
    expect(names()).toEqual(['Износ вала', 'Износ', 'Общий'])
    await click('Износ вала')
    expect(check('Активный дефект Износ вала')).not.toBeChecked()
    expect(check('Опора 2').closest('label')).toHaveTextContent(/^1Опора 2/)
    await click('Удалить дефект Износ вала')
    await click('Отмена удаления')
    expect(button('Сохранить')).toBeDisabled()
    await click('Удалить дефект Износ вала')
    await click('Удалить')
    await click('Отмена')
    expect(names()).toEqual(['Износ вала', 'Износ', 'Общий'])
    await click('Удалить дефект Износ вала')
    await click('Удалить')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    second.unmount()
    expect((await open()).original.possible_defects).toEqual(unit.possible_defects)
})

test('сбой чтения после записи сохраняет правки, общая отмена перечитывает новый блок', async () => {
    const {open, choose, click, failReload, user} = setup()
    const first = await open()
    await click('Добавить блок')
    await click('Блок 3')
    await choose('Добавить дефект', 'Перекос', 'Износ')
    await user.click(check('Опора 2'))
    await user.click(check('Опора 1'))
    await click('Износ')
    await user.click(check('Опора 2'))
    await user.click(check('Активный дефект Износ на опоре 2'))
    failReload()
    await click('Сохранить')
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
            'Не удалось подтвердить сохранение. Правки остались в редакторе.',
        ),
    )
    expect(toast.success).not.toHaveBeenCalled()
    expect(check('Опора 2')).toBeChecked()
    await click('Отмена')
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Данные обновлены.'))
    first.unmount()
    const {original} = await open()
    expect(original.possible_defects).toEqual([
        ...unit.possible_defects,
        expect.objectContaining({
            block: original.blocks[2]!.id,
            diag_state_id: 11,
            fulcrumIds: ['f2', 'f1'],
            is_active: true,
        }),
        expect.objectContaining({
            block: original.blocks[2]!.id,
            diag_state_id: 10,
            fulcrumIds: ['f2'],
            is_active: false,
        }),
    ])
    await click('Насос')
    expect(names()).toEqual(['Нагрев', 'Общий', 'Старый'])
    await click('Блок 3')
    expect(names()).toEqual(['Перекос', 'Износ на опоре 2'])
})

test('снятие последней опоры у старого дефекта и отмена возвращают исходные связи без назначения блока', async () => {
    const {open, click, user} = setup()
    await open()
    await click('Насос')
    await click('Старый')
    await user.click(check('Опора 2'))
    expect(check('Опора 2')).not.toBeChecked()
    await click('Отмена дефекта')
    expect(button('Сохранить')).toBeDisabled()
    await click('Старый')
    expect(check('Опора 2')).toBeChecked()
    await click('Мотор')
    expect(names()).toEqual(['Износ', 'Общий'])
})

test('при удалении блока старый дефект с опорами двух блоков сохраняет оставшуюся связь', async () => {
    const {open, click} = setup()
    await open()
    await click('Удалить блок Насос')
    await click('Удалить')
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('остался без опор'))
    expect(names()).toEqual(['Износ', 'Общий'])
    await click('Общий')
    expect(check('Опора 1')).toBeChecked()
    expect(screen.queryByRole('checkbox', {name: 'Опора 2'})).toBeNull()
    await click('Отмена')
    await click('Насос')
    expect(names()).toEqual(['Нагрев', 'Общий', 'Старый'])
    await click('Общий')
    expect(check('Опора 2')).toBeChecked()
    expect(button('Сохранить')).toBeDisabled()
})

test('восстановленное назначение сохраняет блок, порядок опор и соседние карточки после удаления и новой записи', async () => {
    const sha = 'C'.repeat(64)
    const active = {
        id: 'coupling',
        block: 'a',
        diag_state_id: '624',
        name: 'Муфта',
        number: 1,
        fulcrumIds: ['f2', 'f3'],
        nativeWorkingDsId: 'coupling',
        processorSourceId: 29,
        processorSourceSha256: sha,
        is_active: true,
    }
    const other = {...active, id: 'other', nativeWorkingDsId: 'other', block: 'b'}
    const rest = [
        other,
        {
            id: 'multiple',
            name: 'Муфта',
            diag_state_id: 625,
            block: 'b',
            fulcrumIds: ['f3'],
            custom: {codes: [1, 2]},
        },
        {
            id: 'removed',
            block: 'a',
            name: 'Снято',
            diag_state_id: 624,
            nativeAssignmentRemoved: true,
            fulcrumIds: ['f2', 'f3'],
        },
        {id: 'partial', name: 'Без опор'},
        ...Array.from({length: 38}, (_, index) => ({
            id: 'extra-' + index,
            block: 'b',
            name: 'Другой',
            diag_state_id: 625,
            fulcrumIds: [],
        })),
    ]
    const initial = {
        ...unit,
        fulcrums: [
            {id: 'f2', block: 'a', number: 2},
            {id: 'f3', block: 'b', number: 3},
        ],
        possible_defects: [active, ...rest],
    }
    const {user, click, open, request} = setup(initial)
    const first = await open()
    const cache = queryKeys.database.aggregate(initial.id)
    const tree = queryKeys.equipment.units
    queryClient.setQueryData(tree, [initial, {id: 20}])
    let finish!: (rows: unknown[]) => void
    const late = new Promise<unknown[]>((resolve) => {
        finish = resolve
    })
    const pending = queryClient
        .fetchQuery({queryKey: cache, queryFn: () => late})
        .catch(() => undefined)
    expect(check('Активный дефект Снято')).toBeChecked()
    await click('Муфта')
    expect(check('Опора 2').closest('label')).toHaveTextContent(/^1Опора 2/)
    await user.click(check('Опора 2'))
    await user.click(check('Опора 2'))
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    finish([initial])
    await pending
    const saved = {
        ...initial,
        possible_defects: [{...active, fulcrumIds: ['f3', 'f2']}, ...rest],
    }
    expect(queryClient.getQueryData(cache)).toMatchObject([saved])
    expect(queryClient.getQueryData(tree)).toMatchObject([saved, {id: 20}])
    first.unmount()
    const second = await open()
    expect(second.original.possible_defects).toEqual(saved.possible_defects)
    await click('Удалить дефект Муфта')
    await click('Удалить')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    await user.click(check('Активный дефект Снято'))
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const after = rest.map((item) => (item.id === 'removed' ? {...item, is_active: false} : item))
    const writes = request.mock.calls.filter(([args]) => args.method === apiMethods.update)
    expect(writes).toHaveLength(3)
    const data = writes.at(-1)![0].data as Record<string, unknown>
    expect(JSON.parse(String(data.possible_defects))).toEqual(after)
    expect(data).not.toHaveProperty('dies_editable_diagnostic_states')
    expect(queryClient.getQueryData(cache)).toMatchObject([{possible_defects: after}])
})
