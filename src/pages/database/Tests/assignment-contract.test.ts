import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {createdAssignmentsMatch} from '../api/assignment-cards'
import {fromStandard, toStandard} from '../api/standard-draft'
import {draftForCheck} from '../utils/draft-validation'
import {editorCard} from './fixtures/etalon-editor'
import {mockShaftApi} from './fixtures/middle-shaft'
import {unit} from './fixtures/working-defects'

const sha = 'A'.repeat(64)
const order = ['f2', 'f1']
const first = {
    id: 'ds-a',
    block: 'a',
    diag_state_id: 624,
    name: 'Муфта',
    number: '2',
    is_active: true,
    nativeWorkingDsId: 'ds-a',
    processorSourceId: 29,
    processorSourceSha256: sha,
}
const second = {
    ...first,
    id: 'ds-b',
    nativeWorkingDsId: 'ds-b',
    name: 'Вторая',
    number: '1',
    is_active: false,
    custom: {codes: [1, 2]},
}
const note = {id: 'note', block: 'a', name: 'Без правила'}
const removed = {
    id: 'removed',
    block: 'b',
    nativeAssignmentRemoved: true,
    diag_state_id: 624,
    fulcrumIds: [],
}
const marker = {id: '__fp__', custom: true}
const cards = [{...first, fulcrumIds: order}, {...second, fulcrumIds: order}, note, removed, marker]
const response = [
    {...first, fulcrums: order, fulcrum_ids: order},
    {...second, fulcrum_ids: order},
    note,
    removed,
    marker,
]

test('общая проверка берёт номер рабочего ДС до явной правки номера в карточке', () => {
    const linked = {id: first.id, blockId: first.block, targetNumber: 2}
    const draft = aggregateDraftApi.parse(
        [
            {
                ...unit,
                possible_defects: response,
                dies_editable_diagnostic_states: {contractVersion: 1, items: [linked]},
            },
        ],
        unit.id,
    )
    expect(draftForCheck(draft)).toMatchObject({possible_defects: [{number: 3}, ...cards.slice(1)]})
    expect(draft.possible_defects).toEqual(cards)
    const edited = {...draft, possible_defects: [{...cards[0], number: '4'}]}
    expect(draftForCheck(edited)).toMatchObject({possible_defects: [{number: '4'}]})
})
afterEach(() => vi.restoreAllMocks())

test.each([
    {nativeWorkingDsId: 'other'},
    {processorSourceId: undefined},
    {processorSourceSha256: 'B'.repeat(64)},
    {fulcrumIds: order.toReversed()},
    {number: '1'},
])('не подтверждает создание с подменой данных назначения %j', (patch) => {
    const {
        nativeWorkingDsId: _id,
        processorSourceId: _rule,
        processorSourceSha256: _sha,
        ...card
    } = first
    expect(
        createdAssignmentsMatch(
            [{...card, fulcrumIds: order}],
            [{...first, fulcrumIds: order, ...patch}],
            sha,
        ),
    ).toBe(false)
})

test.each([
    {fulcrums: order},
    {fulcrum_ids: order},
    {fulcrumIds: order},
    {fulcrums: order, fulcrum_ids: order, fulcrumIds: order},
])('в черновике одна упорядоченная привязка для %j', (links) => {
    const raw = {...unit, possible_defects: JSON.stringify([{...first, ...links}])}
    const draft = aggregateDraftApi.parse([raw], unit.id)
    expect(draft.possible_defects).toEqual([cards[0]])
    expect(draft.fulcrums).toEqual(unit.fulcrums)
})

test.each([
    {fulcrumIds: order, fulcrums: order.toReversed()},
    {fulcrumIds: order, fulcrum_ids: []},
    {fulcrums: order, fulcrum_ids: order.toReversed()},
])('не выбирает один из противоречивых списков %j', async (links) => {
    const bad = {...unit, possible_defects: [{...first, ...links}]}
    const {request} = mockShaftApi(false, unit)
    expect(() => aggregateDraftApi.parse([bad], unit.id)).toThrow(/разные списки опор/)
    await expect(aggregateDraftApi.save(unit, bad)).rejects.toThrow(/разные списки опор/)
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('записывает только правку одного экземпляра, оставляя серверные параметры в рабочем ДС', async () => {
    const raw = {
        ...unit,
        possible_defects: response,
        dies_editable_diagnostic_states: {
            contractVersion: 1,
            items: [{id: 'ds-b', parameters: {value: 17}}],
        },
    }
    const {request} = mockShaftApi(false, raw)
    const original = aggregateDraftApi.parse([raw], unit.id)
    expect(original.possible_defects).toEqual(cards)
    expect(original).not.toHaveProperty('dies_editable_diagnostic_states')
    const changed = [
        {...first, is_active: false, name: 'Проверка', number: '3', fulcrumIds: order.toReversed()},
        ...cards.slice(1),
    ]
    const rows = await aggregateDraftApi.save(original, {...original, possible_defects: changed})
    const update = request.mock.calls.find(([a]) => a.method === apiMethods.update)![0]
    const data = update.data as Record<string, unknown>
    expect(data.expectedGraphSha256).toBe(sha)
    expect(data).not.toHaveProperty('dies_editable_diagnostic_states')
    expect(JSON.parse(String(data.possible_defects))).toEqual(changed)
    expect(aggregateDraftApi.parse(rows, unit.id).possible_defects).toEqual(changed)
    expect(raw.dies_editable_diagnostic_states.items[0]?.parameters).toEqual({value: 17})
})

test.each([true, false])(
    'запись эталона сохраняет два экземпляра, служебные поля в источнике — %s',
    (marked) => {
        const unmarked = [first, second].map((row) => {
            const {
                nativeWorkingDsId: _id,
                processorSourceId: _rule,
                processorSourceSha256: _sha,
                ...card
            } = row
            return {...card, fulcrumIds: order}
        })
        const expected = marked ? cards.slice(0, 3) : [...unmarked, note]
        const standard = editorCard()
        standard.snapshot.defects = marked ? response.slice(0, 3) : expected
        const draft = fromStandard(standard)
        expect(draft.possible_defects).toEqual(expected)
        const changed = [{...expected[0], fulcrumIds: order.toReversed()}, ...expected.slice(1)]
        draft.possible_defects = changed
        draft.graphSemanticSha256 = sha
        const patch = toStandard(standard, draft, standard.snapshot.images)
        expect(patch).toEqual({
            etalonId: 20,
            expectedRevision: 1,
            expectedGraphSha256: sha,
            defects: changed,
        })
    },
)

test('проверяет самостоятельные ДС и несогласованных владельцев, снятое назначение не восстанавливает', () => {
    const linked = {
        id: first.id,
        blockId: first.block,
        processorSourceId: 29,
        processorSourceSha256: sha,
        fulcrumIds: order,
    }
    const separate = {...linked, id: 'separate', targetNumber: 1}
    const conflict = {...linked, id: second.id, blockId: 'b'}
    const model = {contractVersion: 1, items: [linked, separate, conflict]}
    const raw = {...unit, possible_defects: response, dies_editable_diagnostic_states: model}
    const draft = aggregateDraftApi.parse([raw], unit.id)
    const check = draftForCheck({...draft, possible_defects: cards.slice(1)})
    expect(check).toMatchObject({
        dies_editable_diagnostic_states: {contractVersion: 1, items: [separate, conflict]},
    })
    expect(check).not.toHaveProperty('diagnosticStatesForCheck')
    expect(raw.dies_editable_diagnostic_states.items).toHaveLength(3)
    const card = editorCard()
    Object.assign(card.snapshot, {defects: response, diesEditableDiagnosticStatesV1: model})
    const standard = fromStandard(card)
    expect(draftForCheck(standard)).toMatchObject({
        dies_editable_diagnostic_states: {contractVersion: 1, items: [separate, conflict]},
    })
    expect(toStandard(card, standard, card.snapshot.images)).toEqual({
        etalonId: card.etalonId,
        expectedRevision: card.revision,
    })
})
