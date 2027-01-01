import {QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi} from '@/entities/aggregate'
import {apiMethods, queryClient} from '@/shared/api'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {AggregateReloadRequiredError} from '../api/save-errors'
import {loadStandardDraft, saveStandardDraft, type StandardEditor} from '../api/standard-draft'
import {AggregateEditor} from '../ui/AggregateEditor'
import {removeItem} from '../utils/draft-remove-item'
import {editorTransport} from './fixtures/etalon-editor'
import {mockShaftApi, original} from './fixtures/middle-shaft'
import {removalPreview} from './fixtures/shaft-removal'

const marker = {
    id: '__fp__',
    _texts: [{id: 't', text: 'Насос'}],
    _fulcrum_placements: {
        f2: {number: 2, placement: {functional: '(10%, 10%)(30%, 30%)'}},
        f3: {number: 3, placement: {cinematic: '(20%, 20%)(40%, 40%)'}},
    },
}
const source = {...original, shafts: [...original.shafts, marker]}
const next = removeItem(source, 'fulcrums', 'f2')
const nodeId = 'unit:standard:20'
let router: ReturnType<typeof createMemoryRouter> | undefined
afterEach(() => {
    router?.dispose()
    vi.restoreAllMocks()
    queryClient.clear()
})

async function open(unit: AggregateDraft, standard?: StandardEditor) {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    for (const kind of ['success', 'warning', 'error'] as const)
        vi.spyOn(toast, kind).mockReturnValue('test')
    router = createMemoryRouter([
        {path: '/', element: <AggregateEditor original={unit} standard={standard} />},
    ])
    render(
        <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    return (name: string) => user.click(screen.getByRole('button', {name}))
}

test.each([
    [0, 'Связей с историей не найдено.'],
    [1, 'Измерения и диагнозы останутся в архиве.'],
] as const)(
    'удаление опоры сохраняет вал, соседей и назначения — %s записей в каждой группе истории',
    async (count, history) => {
        const {request, master} = mockShaftApi(false, source)
        const transport = request.getMockImplementation()!
        request.mockImplementation((args, parse) => {
            if (args.method !== apiMethods.previewShaftRemoval) return transport(args, parse)
            const result = removalPreview(12, 2, args.data)
            result.dependencies.measureRouteItems = 2
            result.dependencies.diagnosisRouteItems = 1
            result.dependencies.assignedMeasurements = count
            result.dependencies.savedMeasurements = count
            result.dependencies.diagnosisHistory = count
            result.dependencies.diagnosisRuns = count
            result.dependencies.diagnosisDParams = count
            return Promise.resolve(parse(result))
        })
        const click = await open(source)
        await click('Удалить опору f2')
        const dialog = screen.getByRole('dialog', {name: 'Удаление опоры'})
        await waitFor(() => expect(dialog).toHaveTextContent('Измерительный маршрут — 2'))
        expect(dialog).toHaveTextContent('Диагностический маршрут — 1')
        expect(dialog).not.toHaveTextContent('Сохранение недоступно')
        expect(dialog).toHaveTextContent('Подшипников к удалению — 1')
        expect(dialog).toHaveTextContent('Со схемы исчезнут метки опор (1)')
        expect(dialog).toHaveTextContent('Удалятся рабочие ДС этого блока (1) — Износ')
        expect(dialog).toHaveTextContent(history)
        await click('Отмена удаления')
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        await click('Удалить опору f2')
        await click('Удалить')
        await click('Сохранить')
        await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
        const saved = aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12)
        expect(saved.shafts).toEqual(next.shafts)
        expect(saved.fulcrums.map((f) => f.id)).toEqual(['f1', 'f3', 'f4'])
        expect(saved.bearings).toMatchObject([{id: 'p1'}, {id: 'p3'}, {id: 'p4'}])
        expect(saved.possible_defects).toEqual([original.possible_defects[1]])
        expect(master()).toBe(2)
        expect(request.mock.calls.filter(([a]) => a.method === apiMethods.update)).toHaveLength(1)
        expect(
            request.mock.calls.find(([a]) => a.method === apiMethods.update)?.[0].data,
        ).toMatchObject({
            shaftRemoval: {shaftIds: [], fulcrumIds: ['f2'], expectedSnapshot: 'b'.repeat(64)},
        })
        expect(request.mock.calls.some(([a]) => a.method === apiMethods.updateProperties)).toBe(
            false,
        )
    },
)

test('неизвестный формат функции не мешает удалить опору', async () => {
    const {request} = mockShaftApi(false, source)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (args.method !== apiMethods.previewShaftRemoval) return transport(args, parse)
        const result = removalPreview(12, 2, args.data)
        return Promise.resolve(
            parse({
                ...result,
                dependencies: {
                    ...result.dependencies,
                    measureRouteItems: null,
                    blockers: ['Прежнее ограничение маршрута'],
                },
            }),
        )
    })
    const click = await open(source)
    await click('Удалить опору f2')
    await waitFor(() =>
        expect(screen.getByRole('dialog')).toHaveTextContent('Измерительный маршрут — не проверен'),
    )
    expect(screen.getByRole('dialog')).not.toHaveTextContent('Сохранение недоступно')
    await click('Удалить')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
})

test('подтверждение показывает названия самостоятельных ДС, отмена сохраняет черновик', async () => {
    const raw = {
        ...source,
        dies_editable_diagnostic_states: {
            contractVersion: 1,
            items: [{id: 'extra', blockId: 'b', stateName: 'Дисбаланс', fulcrumIds: ['f2']}],
        },
    }
    const draft = aggregateDraftApi.parse([raw], source.id)
    const {request} = mockShaftApi(false, draft)
    const click = await open(draft)
    await click('Удалить опору f2')
    expect(screen.getByRole('dialog')).toHaveTextContent(
        'Удалятся рабочие ДС этого блока (2) — Износ, Дисбаланс',
    )
    await click('Отмена удаления')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('предпросмотр для соседней опоры не разрешает отправку удаления', async () => {
    const {request} = mockShaftApi(false, source)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) =>
        args.method === apiMethods.previewShaftRemoval
            ? Promise.resolve(parse(removalPreview(12, 2, {shaftIds: [], fulcrumIds: ['f3']})))
            : transport(args, parse),
    )
    await expect(aggregateDraftApi.save(source, next)).rejects.toThrow(
        'Не удалось проверить зависимости',
    )
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.update)).toBe(false)
})

test.each([
    ['осталась опора', source],
    ['изменён вал', {shafts: next.shafts.slice(1)}],
    ['пропал подшипник', {bearings: []}],
    ['осталась разметка', {shafts: source.shafts}],
    ['исчезло назначение', {possible_defects: []}],
] as const)('повторное чтение обнаруживает ошибку — %s', async (_, patch) => {
    const {request} = mockShaftApi(false, source)
    const transport = request.getMockImplementation()!
    let written = false
    request.mockImplementation((args, parse) => {
        if (args.method === apiMethods.update) written = true
        if (written && args.method === apiMethods.getList)
            return Promise.resolve(parse([{...next, ...patch}]))
        return transport(args, parse)
    })
    await expect(aggregateDraftApi.save(source, next)).rejects.toBeInstanceOf(
        AggregateReloadRequiredError,
    )
})

test.each([
    ['функции ссылаются на опору', false],
    ['номер опоры не определён', true],
] as const)('R13 проверяет только маршруты своей ревизии — %s', async (_, invalid) => {
    const {request} = editorTransport()
    const {draft, details, images} = await loadStandardDraft(nodeId)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (args.method !== apiMethods.previewEtalonFulcrumRemoval) return transport(args, parse)
        return Promise.resolve(
            parse({
                contractVersion: 1,
                etalonId: 20,
                revision: 1,
                fulcrumIds: ['f1'],
                databaseWritePerformed: false,
                dependencies: {
                    measureRouteItems: 2,
                    diagnosisRouteItems: invalid ? null : 1,
                    blockers: [],
                },
            }),
        )
    })
    const click = await open(draft, {nodeId, details, images})
    await click('Удалить опору f1')
    const dialog = screen.getByRole('dialog')
    await waitFor(() => expect(dialog).toHaveTextContent('Измерительный маршрут — 2'))
    expect(dialog).toHaveTextContent(
        invalid ? 'Расчётный маршрут — не проверен' : 'Расчётный маршрут — 1',
    )
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.previewEtalonFulcrumRemoval)?.[0]
            .data,
    ).toEqual({etalonId: 20, expectedRevision: 1, fulcrumIds: ['f1']})
    await click('Удалить')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const saved = await loadStandardDraft(nodeId)
    expect(saved.draft.fulcrums).toEqual([draft.fulcrums[1]])
    expect(screen.queryByRole('button', {name: 'Удалить опору f1'})).toBeNull()
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.previewShaftRemoval)).toBe(
        false,
    )
})

async function saveLastPoint(stale: boolean) {
    const {request, card} = editorTransport()
    card.snapshot.configuration.fulcrums = [{id: 'p', shaft: 's', number: 1}]
    card.snapshot.configuration.bearings = []
    Object.assign(card.snapshot.markup, {_fulcrum_placements: {}})
    const {draft, details, images} = await loadStandardDraft(nodeId)
    const transport = request.getMockImplementation()!
    if (stale)
        request.mockImplementation((args, parse) =>
            args.method === apiMethods.saveEtalon
                ? transport({...args, data: {expectedRevision: 1}}, parse)
                : transport(args, parse),
        )
    const result = saveStandardDraft(nodeId, details, removeItem(draft, 'fulcrums', 'p'), images)
    return {result, draft}
}

test('R13 обнаруживает прежнюю опору в двух согласованных ответах после записи', async () => {
    const {result} = await saveLastPoint(true)
    await expect(result).rejects.toBeInstanceOf(AggregateReloadRequiredError)
})

test('R13 сохраняет вал после удаления единственной опоры без зависимостей', async () => {
    const {result, draft} = await saveLastPoint(false)
    const saved = await result
    expect(saved.draft.fulcrums).toEqual([])
    expect(saved.draft.shafts).toEqual(draft.shafts)
    expect(saved.details.snapshot.properties.masterShaftNo).toBe(1)
})
