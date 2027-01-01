import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {AggregateReloadRequiredError} from '../api/save-errors'
import {fromStandard, saveStandardDraft} from '../api/standard-draft'
import {editorTransport} from './fixtures/etalon-editor'
import {mockShaftApi, original} from './fixtures/middle-shaft'

afterEach(() => vi.restoreAllMocks())

const sha = 'B'.repeat(64)
const selected = {
    id: 'ds',
    block: 'b',
    name: 'Муфта',
    number: '1',
    diag_state_id: 624,
    selectedProcessorSourceId: 29,
    fulcrumIds: ['f2', 'f1'],
}
const confirmed = {
    id: 'ds',
    block: 'b',
    name: 'Муфта',
    number: '1',
    diag_state_id: 624,
    nativeWorkingDsId: 'ds',
    processorSourceId: 29,
    processorSourceSha256: sha,
    is_active: true,
    fulcrums: ['f2', 'f1'],
}

test.each([
    {processorSourceId: 30},
    {diag_state_id: 623},
    {processorSourceSha256: 'C'.repeat(64)},
    {fulcrums: ['f1', 'f2']},
    {nativeWorkingDsId: 'other'},
    {selectedProcessorSourceId: 29},
])('агрегат не подтверждает подмену после записи явного выбора %o', async (change) => {
    const {request} = mockShaftApi(false)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (args.method !== apiMethods.update) return transport(args, parse)
        const data = args.data as Record<string, unknown>
        return transport(
            {
                ...args,
                data: {...data, possible_defects: JSON.stringify([{...confirmed, ...change}])},
            },
            parse,
        )
    })
    await expect(
        aggregateDraftApi.save(original, {
            ...original,
            possible_defects: [selected],
            graphSemanticSha256: sha,
        }),
    ).rejects.toBeInstanceOf(AggregateReloadRequiredError)
    const update = request.mock.calls.find(([a]) => a.method === apiMethods.update)![0]
    expect(update.data).toMatchObject({expectedGraphSha256: sha})
    expect(JSON.parse(String((update.data as Record<string, unknown>).possible_defects))).toEqual([
        {...selected, is_active: true},
    ])
})

test('эталон не подтверждает чужой выбор, даже если ответ записи совпал с чтением', async () => {
    const {card, request} = editorTransport()
    const draft = fromStandard(card)
    draft.graphSemanticSha256 = sha
    draft.possible_defects = [selected]
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) =>
        args.method === apiMethods.saveEtalon
            ? transport(
                  {
                      ...args,
                      data: {
                          ...(args.data as object),
                          defects: [{...confirmed, processorSourceId: 30}],
                      },
                  },
                  parse,
              )
            : transport(args, parse),
    )
    await expect(
        saveStandardDraft('unit:standard:20', card, draft, card.snapshot.images),
    ).rejects.toBeInstanceOf(AggregateReloadRequiredError)
    expect(draft.possible_defects).toEqual([selected])
})

test('без карточки сохраняет явное правило и получает от сервера его маркеры', async () => {
    const {card, request} = editorTransport()
    const draft = fromStandard(card)
    draft.graphSemanticSha256 = sha
    const {diag_state_id: _card, ...choice} = selected
    draft.possible_defects = [{...choice, selectedProcessorSourceId: 30}]
    const transport = request.getMockImplementation()!
    const {diag_state_id: _stored, ...result} = confirmed
    request.mockImplementation((args, parse) =>
        args.method === apiMethods.saveEtalon
            ? transport(
                  {
                      ...args,
                      data: {
                          ...(args.data as object),
                          defects: [{...result, processorSourceId: 30}],
                      },
                  },
                  parse,
              )
            : transport(args, parse),
    )
    const saved = await saveStandardDraft('unit:standard:20', card, draft, card.snapshot.images)
    expect(request.mock.calls[0]![0].data).toMatchObject({
        expectedGraphSha256: sha,
        defects: [{...choice, selectedProcessorSourceId: 30, is_active: true}],
    })
    expect(saved.draft.possible_defects).toMatchObject([
        {processorSourceId: 30, fulcrumIds: ['f2', 'f1']},
    ])
})

test.each([{catalogItemId: 14986}, {rawTargetNo: 0}, {rawTargetNo: undefined}])(
    'при контрольном чтении ОП2 не подтверждает подмену %o',
    async (change) => {
        const {request} = mockShaftApi(false)
        const bearings = [
            {id: 'p1', fulcrum: 'f1', catalogItemId: 14986, rawTargetNo: 0},
            {id: 'p2', fulcrum: 'f1', catalogItemId: 38435, rawTargetNo: 1},
        ]
        const transport = request.getMockImplementation()!
        request.mockImplementation((args, parse) =>
            args.method === apiMethods.update
                ? transport(
                      {
                          ...args,
                          data: {
                              ...(args.data as object),
                              bearings: JSON.stringify([bearings[0], {...bearings[1], ...change}]),
                          },
                      },
                      parse,
                  )
                : transport(args, parse),
        )
        await expect(
            aggregateDraftApi.save(original, {...original, bearings}),
        ).rejects.toBeInstanceOf(AggregateReloadRequiredError)
    },
)
