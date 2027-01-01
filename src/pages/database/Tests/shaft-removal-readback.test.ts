import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods} from '@/shared/api'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {AggregateReloadRequiredError} from '../api/save-errors'
import {loadStandardDraft, saveStandardDraft} from '../api/standard-draft'
import {removeItem} from '../utils/draft-remove-item'
import {editorTransport} from './fixtures/etalon-editor'
import {mockShaftApi, original} from './fixtures/middle-shaft'

afterEach(() => vi.restoreAllMocks())

const marker = {
    id: '__fp__',
    _texts: [{id: 'text', text: 'Насос'}],
    _fulcrum_placements: Object.fromEntries(
        original.fulcrums.map(({id, number}) => [id, {number}]),
    ),
}
const supplements = [
    {id: 'wheel', shaftId: 's3', block: 'b', kind: 'wheel'},
    {id: 'old', shaftId: 's2', block: 'b', kind: 'wheel'},
]
const source = {...original, shafts: [...original.shafts, marker], supplements}
const changed = removeItem(source, 'shafts', 's2')
const wrong: [string, Partial<AggregateDraft>][] = [
    ['остался прежний состав', source],
    [
        'осталось самостоятельное ДС удалённых опор',
        {
            dies_editable_diagnostic_states: {
                contractVersion: 1,
                items: [{id: 'extra', blockId: 'b', fulcrumIds: ['f2']}],
            },
        },
    ],
    ['потерян блок соседних валов', {blocks: []}],
    [
        'изменён номер соседнего вала',
        {shafts: changed.shafts.map((s) => (s.id === 's3' ? {...s, number: 2} : s))},
    ],
    [
        'сохранилась связь с удалённым ведущим',
        {shafts: changed.shafts.map((s) => (s.id === 's3' ? {...s, masterShaftId: 's2'} : s))},
    ],
    ['удалена соседняя опора', {fulcrums: changed.fulcrums.slice(1)}],
    ['остался старый подшипник', {bearings: original.bearings}],
    [
        'подшипник перенесён на другую опору',
        {bearings: [original.bearings[0], {id: 'p4', fulcrum: 'f1'}]},
    ],
    ['осталась связь передачи', {transmissions: original.transmissions}],
    [
        'вернулись удалённые рабочие ДС',
        {
            possible_defects: [
                {...original.possible_defects[0], fulcrumIds: ['f1', 'f4']},
                {...original.possible_defects[1], fulcrumIds: []},
            ],
        },
    ],
    ['сохранились метки удалённых опор', {shafts: [...changed.shafts.slice(0, 2), marker]}],
    [
        'добавлена чужая разметка опоры',
        {
            shafts: [
                ...changed.shafts.slice(0, 2),
                {...marker, _fulcrum_placements: {f1: {number: 1, placement: {functional: 'x'}}}},
            ],
        },
    ],
    [
        'номер в разметке противоречит номеру опоры',
        {
            shafts: [
                ...changed.shafts.slice(0, 2),
                {...marker, _fulcrum_placements: {f1: {number: 4}}},
            ],
        },
    ],
    ['пропал довесок соседнего вала', {supplements: []}],
    ['остался довесок удалённого вала', {supplements}],
    [
        'уцелела обратная ссылка на ведомый вал',
        {shafts: changed.shafts.map((s) => (s.id === 's1' ? {...s, slaveShaftIds: ['s2']} : s))},
    ],
    [
        'изменена привязка соседней опоры',
        {fulcrums: changed.fulcrums.map((p) => (p.id === 'f4' ? {...p, shaft: 's1'} : p))},
    ],
]

function workingReadback(patch: Partial<AggregateDraft>) {
    const {request} = mockShaftApi(false, source)
    const transport = request.getMockImplementation()!
    let written = false
    request.mockImplementation((args, parse) => {
        if (args.method === apiMethods.update) written = true
        if (written && args.method === apiMethods.getList)
            return Promise.resolve(parse([{...changed, ...patch}]))
        return transport(args, parse)
    })
    return aggregateDraftApi.save(source, changed)
}

test.each(wrong)('рабочий агрегат не подтверждает запись, если %s', async (_, patch) => {
    await expect(workingReadback(patch)).rejects.toMatchObject({
        cause: expect.objectContaining({message: expect.stringMatching(/После удаления вала/)}),
    })
})

test('рабочий агрегат принимает другой формат ссылок и порядок выдачи', async () => {
    const rows = await workingReadback({
        shafts: [...changed.shafts].reverse(),
        supplements: [{id: 'wheel', shaft: 's3', block: 'b', kind: 'wheel'}],
    })
    expect(aggregateDraftApi.parse(rows, source.id).fulcrums).toEqual(changed.fulcrums)
})

test('принимает добавленные сервером номера опор в служебной разметке', async () => {
    const {request} = mockShaftApi(false)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (args.method !== apiMethods.update) return transport(args, parse)
        const marker = {id: '__fp__', _fulcrum_placements: {f1: {number: 1}, f4: {number: 4}}}
        const data = args.data as AggregateDraft
        return transport({...args, data: {...data, shafts: [...data.shafts, marker]}}, parse)
    })
    const rows = await aggregateDraftApi.save(original, removeItem(original, 'shafts', 's2'))
    expect(aggregateDraftApi.parse(rows, original.id).fulcrums).toEqual(changed.fulcrums)
})

test('изменение соседнего вала между предпросмотром и записью отменяет отправку', async () => {
    const {request} = mockShaftApi(false, source)
    const transport = request.getMockImplementation()!
    let checked = false
    request.mockImplementation((args, parse) => {
        if (args.method === apiMethods.previewShaftRemoval) checked = true
        if (checked && args.method === apiMethods.getList) {
            const latest = structuredClone(source)
            Object.assign(latest.shafts[0]!, {name: 'Другое имя'})
            return Promise.resolve(parse([latest]))
        }
        return transport(args, parse)
    })
    await expect(aggregateDraftApi.save(source, changed)).rejects.toThrow(
        'Состав агрегата изменился',
    )
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('рабочий агрегат не подтверждает запись при подмене задающего вала', async () => {
    const {request} = mockShaftApi(false, source)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (args.method === apiMethods.getProperties)
            return Promise.resolve(
                parse({
                    contractVersion: 3,
                    id: 12,
                    properties: {masterShaftNo: 3},
                    availableMasterShafts: [
                        {id: 's1', number: 1},
                        {id: 's3', number: 3},
                    ],
                }),
            )
        return transport(args, parse)
    })
    await expect(aggregateDraftApi.save(source, changed)).rejects.toMatchObject({
        cause: expect.objectContaining({message: expect.stringMatching(/задающий вал/)}),
    })
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.updateProperties)).toBe(
        false,
    )
})

const node = 'unit:standard:20'
async function saveStandard(mode: 'ok' | 'stale' | 'master') {
    const {card, request} = editorTransport()
    const {shafts, fulcrums, transmissions, bearings, possible_defects} = structuredClone(original)
    Object.assign(card.snapshot.configuration, {
        shafts,
        fulcrums,
        transmissions,
        bearings,
        supplements,
    })
    card.snapshot.properties.masterShaftNo = 2
    card.snapshot.defects = possible_defects
    Object.assign(card.snapshot.markup, marker)
    const {draft, details, images} = await loadStandardDraft(node)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (mode === 'ok' || args.method !== apiMethods.saveEtalon) return transport(args, parse)
        // Оба ответа сервера согласованы между собой, но отличаются от отправленной правки.
        const data =
            mode === 'stale'
                ? {expectedRevision: details.revision}
                : {...(args.data as object), properties: {masterShaftNo: 3}}
        return transport({...args, data}, parse)
    })
    return saveStandardDraft(node, details, removeItem(draft, 'shafts', 's2'), images)
}

test.each(['stale', 'master'] as const)(
    'R13 не подтверждает неверный результат удаления (%s)',
    async (mode) => {
        await expect(saveStandard(mode)).rejects.toBeInstanceOf(AggregateReloadRequiredError)
    },
)

test('R13 подтверждает удаление среднего вала и его опор с сохранением соседей', async () => {
    const result = await saveStandard('ok')
    expect(result.draft.fulcrums).toEqual(changed.fulcrums)
    expect(result.details.snapshot.properties.masterShaftNo).toBe(1)
    expect(result.draft.shafts).toEqual(changed.shafts)
    expect(result.draft.supplements).toEqual([supplements[0]])
})
