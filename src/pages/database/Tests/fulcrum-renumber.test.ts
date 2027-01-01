import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {AggregateConflictError, AggregateReloadRequiredError} from '../api/save-errors'
import {fromStandard, toStandard} from '../api/standard-draft'
import {patchItem} from '../utils/draft-patch-item'
import {prepareDraft} from '../utils/draft-validation'
import {restoreFulcrumNumbers} from '../utils/fulcrum-numbering'
import {editorCard} from './fixtures/etalon-editor'

const unit: AggregateDraft = {
    id: 28,
    name: 'Привод',
    deleted_at: null,
    blocks: [
        {id: 'a', first_fulcrum: '2'},
        {id: 'b', first_fulcrum: '10'},
    ],
    shafts: [
        {id: 's', block: 'a', number: 1},
        {
            id: '__fp__',
            _fulcrum_placements: {
                x: {number: 2, placement: {functional: 'позиция'}},
                y: {number: 4},
            },
        },
    ],
    fulcrums: [
        {id: 'x', number: 2, shaft: 's', name: 'Опора 2'},
        {id: 'y', block: 'a', name: 'Передняя'},
        {id: 'z', number: 10, block: 'b'},
    ],
    transmissions: [],
    bearings: [{id: 'br', fulcrum: 'x'}],
    possible_defects: [{id: 'd', block: 'a', fulcrumIds: ['y', 'x']}],
}
const baseline = restoreFulcrumNumbers(unit)
const shift = () => patchItem(baseline, 'blocks', 'a', 'first_fulcrum', '5')
const changes = [
    {fulcrumId: 'x', expectedOldNumber: 2, newNumber: 5},
    {fulcrumId: 'y', expectedOldNumber: 4, newNumber: 7},
]
const blockStarts = [{blockId: 'a', expectedFirst: 2, newFirst: 5}]
const moves = changes.map(({fulcrumId, expectedOldNumber, newNumber}) => ({
    fulcrumId,
    blockId: 'a',
    oldNumber: expectedOldNumber,
    newNumber,
}))
const preview = {
    unitId: 28,
    canApply: true,
    digestSha256: 'A'.repeat(64),
    writeSnapshotDigestSha256: 'B'.repeat(64),
    moves,
    blockStarts,
    databaseWritePerformed: false,
    deviceWritePerformed: false,
    writePreflight: {technicalReady: true},
}
afterEach(() => vi.restoreAllMocks())

function transport(
    result: AggregateDraft,
    overrides: Record<string, unknown> = {},
    current = unit,
) {
    let saved = false
    return vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        switch (args.method) {
            case apiMethods.getList:
                return parse([saved ? result : current])
            case apiMethods.previewFulcrumRenumber:
                return parse({...preview, ...overrides})
            case apiMethods.applyFulcrumRenumber:
                saved = true
                return parse({
                    uid: 28,
                    moves,
                    committed: true,
                    databaseWritePerformed: true,
                    deviceWritePerformed: false,
                    previewDigestSha256: preview.digestSha256,
                })
            default:
                throw Error('Лишняя операция ' + args.method)
        }
    })
}

test('Первая опора сдвигает только свой блок с пропусками, свободной опорой и метками', () => {
    const draft = shift()
    expect(draft.fulcrums.map((row) => Number(row.number))).toEqual([5, 7, 10])
    expect(draft.fulcrums.map((row) => row.name)).toEqual(['Опора 5', 'Передняя', undefined])
    expect(draft.shafts[1]?._fulcrum_placements).toEqual({
        x: {number: 5, placement: {functional: 'позиция'}},
        y: {number: 7},
    })
    expect(draft.possible_defects).toEqual(unit.possible_defects)
    expect(draft.bearings).toEqual(unit.bearings)
    expect(unit.fulcrums[0]?.number).toBe(2)
})

test('ручное имя с числом сохраняется, автоматическое следует за номером после очистки поля', () => {
    const draft = {
        ...baseline,
        fulcrums: baseline.fulcrums.map((row) =>
            row.id === 'y' ? {...row, name: 'Опора 20'} : row,
        ),
    }
    const cleared = patchItem(draft, 'fulcrums', 'x', 'number', '')
    const result = patchItem(
        patchItem(cleared, 'fulcrums', 'x', 'number', '6'),
        'fulcrums',
        'y',
        'number',
        '7',
    )
    expect(result.fulcrums.map((row) => row.name)).toEqual(['Опора 6', 'Опора 20', undefined])
})

test('другие изменения не теряются при отправке отдельной операции', async () => {
    const request = transport(shift())
    await expect(aggregateDraftApi.save(unit, {...shift(), name: 'Другое имя'})).rejects.toThrow(
        'отдельно',
    )
    expect(request).not.toHaveBeenCalled()
})

test('рабочий агрегат передаёт обе версии и подтверждает номера повторным чтением', async () => {
    const draft = prepareDraft(baseline, shift())
    const request = transport(draft)
    await aggregateDraftApi.save(unit, draft)
    const calls = request.mock.calls.map(([r]) => r)
    expect(calls.map((r) => r.method)).toEqual([
        apiMethods.previewFulcrumRenumber,
        apiMethods.getList,
        apiMethods.applyFulcrumRenumber,
        apiMethods.getList,
    ])
    expect(calls[0]?.data).toEqual({id: 28, changes, blockStarts})
    expect(calls[2]?.data).toEqual({
        id: 28,
        changes,
        blockStarts,
        confirmAction: 'apply',
        expectedPreviewDigest: preview.digestSha256,
        expectedWriteSnapshotDigestSha256: preview.writeSnapshotDigestSha256,
    })
})

test('чужой план, отсутствие допуска и конфликт исходного состава исключают запись', async () => {
    for (const override of [
        {unitId: 29},
        {moves: [moves[1]]},
        {canApply: false},
        {blockStarts: []},
    ]) {
        const request = transport(shift(), override)
        await expect(aggregateDraftApi.save(unit, shift())).rejects.toThrow(
            /другого состава|не разрешает/,
        )
        expect(request.mock.calls.map(([r]) => r.method)).toEqual([
            apiMethods.previewFulcrumRenumber,
        ])
        request.mockRestore()
    }
    const request = transport(shift(), {}, {...unit, fulcrums: unit.fulcrums.slice(1)})
    await expect(aggregateDraftApi.save(unit, shift())).rejects.toBeInstanceOf(
        AggregateConflictError,
    )
    expect(request.mock.calls).toHaveLength(2)
})

test('подмена координат или номера после записи требует обновления', async () => {
    for (const result of [baseline, {...shift(), shafts: unit.shafts.slice(0, 1)}]) {
        const request = transport(result)
        await expect(aggregateDraftApi.save(unit, shift())).rejects.toBeInstanceOf(
            AggregateReloadRequiredError,
        )
        request.mockRestore()
    }
})

test('отдельная смена номера в R13 сохраняет начало блока, при сдвиге указывает его явно', () => {
    const card = editorCard()
    const before = fromStandard(card)
    const single = patchItem(before, 'fulcrums', 'f2', 'number', '7')
    expect(toStandard(card, single, card.snapshot.images).fulcrumRenumber).toEqual({
        blockStarts: [],
        changes: [{fulcrumId: 'f2', expectedOldNumber: 2, newNumber: 7}],
    })
    const shifted = patchItem(before, 'blocks', 'b', 'first_fulcrum', '6')
    expect(toStandard(card, shifted, card.snapshot.images).fulcrumRenumber?.blockStarts).toEqual([
        {blockId: 'b', expectedFirst: 1, newFirst: 6},
    ])
})

test('после смены сессии при сверке состава не отправляет перенумерацию', async () => {
    const draft = prepareDraft(baseline, shift())
    const request = transport(draft)
    const isCurrent = () => !request.mock.calls.some(([args]) => args.method === apiMethods.getList)
    await expect(aggregateDraftApi.save(unit, draft, undefined, isCurrent)).rejects.toThrow(
        'Сессия завершена',
    )
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
        apiMethods.previewFulcrumRenumber,
        apiMethods.getList,
    ])
})
