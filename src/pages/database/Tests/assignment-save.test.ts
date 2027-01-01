import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {mockShaftApi, original} from './fixtures/middle-shaft'

afterEach(() => vi.restoreAllMocks())

const assignment = {
    ...original.possible_defects[0]!,
    diag_state_id: 23,
    processorSourceId: 7,
    nativeWorkingDsId: 'd1',
    processorSourceSha256: 'A'.repeat(64),
}
const unit = {...original, possible_defects: [assignment]}

test('при чтении приводит однозначные ссылки к fulcrum и сохраняет конфликт до записи', async () => {
    const conflict = {id: 'p3', fulcrum: 'f1', fulcrumId: 'f2'}
    const marker = {id: '__fp__', fulcrumId: 'marker'}
    const bearings = [
        {id: 'p1', fulcrumId: 'f1'},
        {id: 'p2', fulcrum: 'f1', fulcrumId: 'f1'},
        conflict,
        marker,
    ]
    const {request} = mockShaftApi(false, {...unit, bearings: JSON.stringify(bearings)})
    const draft = aggregateDraftApi.parse(await aggregateDraftApi.read(unit.id), unit.id)
    expect(draft.bearings).toEqual([
        {id: 'p1', fulcrum: 'f1'},
        {id: 'p2', fulcrum: 'f1'},
        conflict,
        marker,
    ])
    await aggregateDraftApi.save(draft, {...draft, name: 'Редуктор 2'})
    const update = request.mock.calls.find(([args]) => args.method === apiMethods.update)![0]
    expect(update.data).not.toHaveProperty('bearings')
    await expect(aggregateDraftApi.save(draft, {...draft, bearings: [conflict]})).rejects.toThrow(
        /p3.+разные опоры/,
    )
    expect(request.mock.calls.filter(([args]) => args.method === apiMethods.update)).toHaveLength(1)
})

test('при смене написания ссылки сервером не сообщает о чужой правке модели', async () => {
    const before = {...unit, bearings: [{id: 'p1', fulcrumId: 'f1'}]}
    const after = {...unit, bearings: [{id: 'p1', fulcrum: 'f1', catalogItemId: 7}]}
    mockShaftApi(false, {...unit, bearings: [{id: 'p1', fulcrum: 'f1'}]})
    const rows = await aggregateDraftApi.save(before, after)
    expect(aggregateDraftApi.parse(rows, unit.id).bearings).toEqual(after.bearings)
})

test('перечитывает изменённый порядок опор вместе с прежними служебными полями', async () => {
    const {request} = mockShaftApi(false, unit)
    const order = ['f2', 'f1', 'f4']
    const updated = {...assignment, fulcrumIds: order}
    const rows = await aggregateDraftApi.save(unit, {...unit, possible_defects: [updated]})
    const saved = aggregateDraftApi.parse(rows, unit.id)
    expect(saved.possible_defects).toEqual([updated])
    const update = request.mock.calls.find(([args]) => args.method === apiMethods.update)![0]
    expect(update.data).not.toHaveProperty('linkScope')
    expect(update.data).not.toHaveProperty('dies_editable_diagnostic_states')
})

test('сохранение имени агрегата не восстанавливает снятое на сервере назначение', async () => {
    const {request} = mockShaftApi(false, {...unit, possible_defects: []})
    const rows = await aggregateDraftApi.save(unit, {...unit, name: 'Новое имя'})
    const update = request.mock.calls.find(([args]) => args.method === apiMethods.update)![0]
    expect(update.data).not.toHaveProperty('possible_defects')
    expect(aggregateDraftApi.parse(rows, unit.id)).toMatchObject({
        name: 'Новое имя',
        possible_defects: [],
    })
})

test('не возвращает старое назначение при одновременной правке списка', async () => {
    const {request} = mockShaftApi(false, {...unit, possible_defects: []})
    await expect(
        aggregateDraftApi.save(unit, {
            ...unit,
            possible_defects: [{...assignment, name: 'Дефект'}],
        }),
    ).rejects.toThrow(/назначения.+изменились/i)
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('не перезаписывает чужое изменение привязки при правке другого подшипника', async () => {
    const stored = unit.bearings.map((row) => (row.id === 'p1' ? {...row, fulcrum: 'f2'} : row))
    const {request} = mockShaftApi(false, {...unit, bearings: stored})
    const bearings = unit.bearings.map((row) => (row.id === 'p2' ? {...row, name: 'Другой'} : row))
    await expect(aggregateDraftApi.save(unit, {...unit, bearings})).rejects.toThrow(
        /подшипник.+изменились/i,
    )
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('не отправляет конфликтующие ссылки подшипника', async () => {
    const {request} = mockShaftApi(false, unit)
    const bearings = [{id: 'p1', fulcrum: 'f1', fulcrumId: 'f2'}]
    await expect(aggregateDraftApi.save(unit, {...unit, bearings})).rejects.toThrow(
        /p1.+разные опоры/,
    )
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test.each(['ASSIGNMENT_IDENTITY_CONFLICT', 'ASSIGNMENT_DIVERGED'])(
    'после отказа %s предлагает перечитать назначения через отмену',
    async (code) => {
        mockShaftApi(`${code}: d1`, unit)
        await expect(aggregateDraftApi.save(unit, {...unit, possible_defects: []})).rejects.toThrow(
            /Отмена.+с сервера/,
        )
    },
)

test.each([
    ['ASSIGNMENT_GRAPH_STALE: d1', /верси.+правил/i],
    ['ASSIGNMENT_LINK_INVALID: d1', /блок.+опор/i],
    ['ASSIGNMENT_RULE_UNVERIFIED: d1', /правил/i],
    ['BEARING_FULCRUM_CONFLICT: p2', /подшипник.+разные опоры/i],
    ['DIAG_DEFECT_PARAMETER_UNRESOLVED: 127', /параметр.+127/i],
])('объясняет отказ %s', async (message, expected) => {
    mockShaftApi(message, unit)
    await expect(
        aggregateDraftApi.save(unit, {
            ...unit,
            possible_defects: [{...assignment, name: 'Дефект'}],
        }),
    ).rejects.toThrow(expected)
})

test('подготовка опор не передаёт серверную модель и рабочие назначения', async () => {
    const recovered = {...unit, dies_editable_diagnostic_states: {contractVersion: 1, items: []}}
    const {request} = mockShaftApi(false, recovered)
    await aggregateDraftApi.save(recovered, {...recovered, name: 'Редуктор 2'})
    const preview = request.mock.calls.find(
        ([a]) => a.method === apiMethods.prepareAggregateFulcrums,
    )![0]
    const {id, blocks, shafts, fulcrums} = unit
    expect(preview.data).toEqual({unit: {id, blocks, shafts, fulcrums}})
})

test('не заменяет противоречивые списки опор на новый порядок', async () => {
    const conflicted = {
        ...unit,
        possible_defects: [{...assignment, fulcrum_ids: ['f1', 'f2', 'f4']}],
    }
    const {request} = mockShaftApi(false, conflicted)
    await expect(aggregateDraftApi.save(conflicted, unit)).rejects.toThrow(/разные списки опор/)
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('при правке назначения не возвращает прежнюю топологию после смены опоры на сервере', async () => {
    const {request} = mockShaftApi(false, {
        ...unit,
        fulcrums: unit.fulcrums.map((f) => (f.id === 'f1' ? {...f, shaft: 's2'} : f)),
    })
    await expect(aggregateDraftApi.save(unit, {...unit, possible_defects: []})).rejects.toThrow(
        /опоры.+изменились/i,
    )
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('читает карточки из строкового JSON, сохраняя поля восстановленного назначения', async () => {
    mockShaftApi(false, {...unit, possible_defects: JSON.stringify(unit.possible_defects)})
    const rows = await aggregateDraftApi.read(unit.id)
    expect(aggregateDraftApi.parse(rows, unit.id).possible_defects).toEqual(unit.possible_defects)
})

test.each([
    ['P2C_DS_DUPLICATE_FULCRUM: f3', /опор.+дважды/i],
    ['P2C_DS_PARAMETER_INVALID: debug', /параметр/i],
    ['ASSIGNMENT_ENABLED_INVALID: d1', /активност/i],
    ['ASSIGNMENT_READBACK_MISMATCH', /провер.+запис/i],
])('отказ %s не раскрывает технические подробности', async (message, expected) => {
    mockShaftApi(message, unit)
    await expect(aggregateDraftApi.save(unit, {...unit, possible_defects: []})).rejects.toThrow(
        expected,
    )
})
