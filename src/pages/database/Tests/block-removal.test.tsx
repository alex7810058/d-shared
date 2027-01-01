import {QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi} from '@/entities/aggregate'
import {apiMethods, ApiResponseError, queryClient} from '@/shared/api'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {AggregateReloadRequiredError} from '../api/save-errors'
import {verifyShaftRemoval} from '../api/shaft-removal-readback'
import {loadStandardDraft, saveStandardDraft, type StandardEditor} from '../api/standard-draft'
import {AggregateEditor} from '../ui/AggregateEditor'
import {removeBlock} from '../utils/draft-remove-block'
import {editorTransport} from './fixtures/etalon-editor'
import {mockShaftApi, original} from './fixtures/middle-shaft'
import {removalPreview} from './fixtures/shaft-removal'

const blocks = ['a', 'b', 'c'].map((id, i) => ({
    id,
    name: ['Двигатель', 'Редуктор', 'Насос'][i],
    blockNumber: i + 1,
    first_fulcrum: ['1', '2', '4'][i],
    first_shaft: String(i + 1),
}))
const source = {
    ...original,
    blocks,
    shafts: [
        ...original.shafts.map((row, i) => ({
            ...row,
            block: blocks[i]!.id,
            slaveShaftIds: i < 2 ? ['s' + (i + 2)] : [],
        })),
        {
            id: '__fp__',
            _fulcrum_placements: {
                f2: {number: 2, placement: {functional: '(10%, 10%)(30%, 30%)'}},
                f4: {number: 4},
            },
        },
    ],
    transmissions: original.transmissions.map((row, i) => ({...row, block: blocks[i + 1]!.id})),
    fulcrums: original.fulcrums.map((row, i) => ({
        ...row,
        block: blocks[[0, 1, 1, 2][i]!]!.id,
        shaft: i === 2 ? '' : row.shaft,
    })),
    supplements: [
        {id: 'wheel', shaftId: 's2'},
        {id: 'keep', shaft: 's3'},
    ],
    possible_defects: [
        {id: 'own', name: 'Износ', block: 'b', fulcrumIds: ['f1']},
        {id: 'empty', name: 'Нагрев', block: 'b', fulcrumIds: []},
        {id: 'foreign', block: 'a', fulcrumIds: ['f4', 'f2', 'f1']},
        {id: 'legacy', fulcrumIds: ['f3']},
    ],
}
const operation = {blockIds: ['b'], shaftIds: ['s2'], fulcrumIds: ['f2', 'f3']}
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
    const click = (name: string) => user.click(screen.getByRole('button', {name}))
    await click('Удалить блок Редуктор')
    return click
}

function verify(unit: AggregateDraft) {
    expect(unit.blocks).toEqual([blocks[0], {...blocks[2], blockNumber: 2}])
    expect(unit.shafts[0]?.slaveShaftIds).toEqual([])
    expect(unit.shafts[1]).toMatchObject({
        id: 's3',
        number: '3',
        drivingShaft: null,
        transmission: null,
    })
    expect(unit.shafts[1]).not.toHaveProperty('masterShaftId')
    expect(unit.shafts[1]).not.toHaveProperty('transmissionId')
    expect(unit.shafts[2]?._fulcrum_placements).toEqual({f4: {number: 4}})
    expect(unit.transmissions).toEqual([{id: 't2', block: 'c', master: '', slave: ''}])
    expect(unit.fulcrums).toEqual([source.fulcrums[0], source.fulcrums[3]])
    expect(unit.bearings).toMatchObject([{id: 'p1'}, {id: 'p4'}])
    expect(unit.supplements).toEqual([source.supplements[1]])
    expect(unit.possible_defects).toEqual([
        {id: 'foreign', block: 'a', fulcrumIds: ['f4', 'f1']},
        {id: 'legacy', fulcrumIds: []},
    ])
}

test('предпросмотр и удаление среднего блока с опорой без вала, независимое чтение рабочего агрегата', async () => {
    const {request, master} = mockShaftApi(false, source)
    const click = await open(source)
    const dialog = screen.getByRole('dialog', {name: 'Удаление блока'})
    await waitFor(() => expect(dialog).toHaveTextContent('Измерительный маршрут — 0'))
    for (const line of [
        'Валы № 2',
        'Опоры № 2, 3',
        'Подшипников к удалению — 2',
        'Довесков к удалению — 1',
        'Передач к удалению — 1',
        'Передачи останутся без привязки к валам (1)',
        'Со схемы исчезнут метки опор (1)',
        'Удалятся рабочие ДС этого блока (2) — Износ, Нагрев',
        'В остальных дефектах (2)',
    ])
        expect(dialog).toHaveTextContent(line)
    await click('Удалить')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    verify(aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12))
    expect(master()).toBe(1)
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.update)?.[0].data,
    ).toMatchObject({shaftRemoval: {...operation, expectedSnapshot: 'b'.repeat(64)}})
})

test('замена последнего блока сохраняет черновик при повторе номера опоры и принимает свободные номера', async () => {
    const unit = {
        ...original,
        blocks: [{...original.blocks[0]!, name: 'Редуктор', first_shaft: '2'}],
        shafts: [{id: 's2', number: '2', block: 'b'}],
        fulcrums: [{id: 'f', number: 1, block: 'b', shaft: 's2'}],
        bearings: [],
        transmissions: [],
        possible_defects: [],
    }
    const {request} = mockShaftApi(false, unit)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (args.method === apiMethods.update) {
            const {fulcrums} = args.data as AggregateDraft
            if (fulcrums.some((point) => Number(point.number) === 1))
                throw new ApiResponseError('SHAFT_REMOVAL_NUMBER_REUSED')
        }
        return transport(args, parse)
    })
    const click = await open(unit)
    const user = userEvent.setup()
    await click('Удалить')
    await click('Добавить блок')
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    await click('Добавить вал')
    await click('Сохранить')
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
            'Новая опора получила номер удаляемой опоры. В базе осталась прежняя конфигурация. Укажите свободный номер и сохраните ещё раз.',
        ),
    )
    expect(aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12).blocks[0]?.id).toBe('b')
    await user.click(screen.getByRole('tab', {name: 'Общие'}))
    const first = screen.getByLabelText('Первая опора')
    expect(first).toHaveValue(1)
    await user.clear(first)
    await user.type(first, '5')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const saved = aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12)
    expect(saved.blocks).toMatchObject([{name: 'Блок 1', maxSpeed: 7.1}])
    expect(saved.blocks[0]?.id).not.toBe('b')
    expect(saved.shafts[0]).toMatchObject({number: '1', block: saved.blocks[0]?.id})
    expect(saved.fulcrums.map((point) => Number(point.number))).toEqual([5, 6])
})

test('R13 проверяет функции по ревизии и сохраняет удаление одним запросом', async () => {
    const {request, card} = editorTransport()
    const {shafts, fulcrums, bearings, supplements, transmissions} = source
    Object.assign(card.snapshot.configuration, {
        blocks,
        shafts: shafts.slice(0, 3),
        fulcrums,
        bearings,
        supplements,
        transmissions,
    })
    Object.assign(card.snapshot.markup, shafts[3])
    card.snapshot.properties.masterShaftNo = 2
    card.snapshot.defects = source.possible_defects
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) =>
        args.method === apiMethods.previewEtalonFulcrumRemoval
            ? Promise.resolve(
                  parse({
                      contractVersion: 1,
                      etalonId: 20,
                      revision: 1,
                      fulcrumIds: ['f2', 'f3'],
                      dependencies: {measureRouteItems: 1, diagnosisRouteItems: 3},
                      databaseWritePerformed: false,
                  }),
              )
            : transport(args, parse),
    )
    const {draft, details, images} = await loadStandardDraft(nodeId)
    const click = await open(draft, {nodeId, details, images})
    await waitFor(() =>
        expect(screen.getByRole('dialog')).toHaveTextContent('Расчётный маршрут — 3'),
    )
    await click('Удалить')
    await click('Сохранить')
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const saved = await loadStandardDraft(nodeId)
    verify(saved.draft)
    expect(saved.details.revision).toBe(2)
    expect(saved.details.snapshot.properties.masterShaftNo).toBe(1)
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.saveEtalon)?.[0].data,
    ).toMatchObject({expectedRevision: 1, shaftRemoval: operation})
})

test('дубликат метки соседней опоры после подготовки API допустим только с теми же координатами', () => {
    const placement = {functional: '(10%, 20%)(30%, 40%)'}
    const unit = {
        ...source,
        fulcrums: source.fulcrums.map((row) => (row.id === 'f4' ? {...row, placement} : row)),
    }
    const draft = removeBlock(unit, 'b', unit)
    const result = (value: unknown) => ({
        ...draft,
        shafts: [
            ...draft.shafts.slice(0, 2),
            {id: '__fp__', _fulcrum_placements: {f4: {number: 4, placement: value}}},
        ],
    })
    expect(verifyShaftRemoval(unit, draft, result(placement))).toBe(true)
    expect(() => verifyShaftRemoval(unit, draft, result({functional: '(1%, 2%)(3%, 4%)'}))).toThrow(
        'После удаления блока',
    )
})

test('при несовпадении ID блока в предпросмотре запись не начинается', async () => {
    const {request} = mockShaftApi(false, source)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) =>
        args.method === apiMethods.previewShaftRemoval
            ? Promise.resolve(parse(removalPreview(12, 2, {...operation, blockIds: ['a']})))
            : transport(args, parse),
    )
    const click = await open(source)
    await click('Удалить')
    await click('Сохранить')
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('проверить зависимости')),
    )
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.update)).toBe(false)
    expect(screen.queryByRole('button', {name: 'Удалить блок Редуктор'})).toBeNull()
    await click('Отмена')
    expect(screen.getByRole('button', {name: 'Удалить блок Редуктор'})).toBeVisible()
})

test('при повторе номера опоры эталона сообщает причину отказа и способ исправления', async () => {
    const {request} = editorTransport()
    const {draft, details, images} = await loadStandardDraft(nodeId)
    request.mockRejectedValueOnce(new ApiResponseError('SHAFT_REMOVAL_NUMBER_REUSED'))
    await expect(
        saveStandardDraft(nodeId, details, {...draft, blocks: []}, images),
    ).rejects.toThrow('Укажите свободный номер и сохраните ещё раз.')
})

test('R13 проверяет исчезновение блока даже без валов и опор', async () => {
    const {card, request} = editorTransport()
    card.snapshot.configuration.blocks.push({
        ...card.snapshot.configuration.blocks[0]!,
        id: 'empty',
    })
    const {draft, details, images} = await loadStandardDraft(nodeId)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) =>
        args.method === apiMethods.saveEtalon
            ? transport({...args, data: {expectedRevision: 1}}, parse)
            : transport(args, parse),
    )
    await expect(
        saveStandardDraft(nodeId, details, {...draft, blocks: draft.blocks.slice(0, 1)}, images),
    ).rejects.toBeInstanceOf(AggregateReloadRequiredError)
})
