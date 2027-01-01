import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError} from '@/shared/api'

import {AggregateConflictError, AggregateReloadRequiredError} from '../api/save-errors'
import {fromStandard, toStandard, loadStandardDraft, saveStandardDraft} from '../api/standard-draft'
import {patchItem} from '../utils/draft-patch-item'
import {nestedItems} from '../utils/nested-elements'
import {editorCard, editorTransport} from './fixtures/etalon-editor'

const node = 'unit:standard:20'
afterEach(() => vi.restoreAllMocks())

test('редактор принимает подтверждённое добавление правил без правки исходного снимка', async () => {
    const {card} = editorTransport()
    const fromSha256 = 'A'.repeat(64)
    const toSha256 = 'B'.repeat(64)
    const change = {id: 'ds', processorSourceId: 7, fromSha256, toSha256}
    Object.assign(card, {assignmentVersionChanges: [change]})
    card.snapshot.defects = [
        {
            id: 'ds',
            block: 'b',
            name: 'Муфта',
            nativeWorkingDsId: 'ds',
            processorSourceSha256: fromSha256,
            processorSourceId: 7,
            fulcrumIds: ['f2', 'f1'],
        },
    ]
    const {details, draft, images} = await loadStandardDraft(node)
    expect(details.snapshot.defects[0]).toMatchObject({processorSourceSha256: fromSha256})
    const [row] = nestedItems(draft.possible_defects)
    expect(row).toMatchObject({processorSourceSha256: toSha256})
    expect(toStandard(details, draft, images)).not.toHaveProperty('defects')
    draft.possible_defects = [{...row, name: 'Новая подпись'}]
    expect(toStandard(details, draft, images)).toMatchObject({
        expectedGraphSha256: toSha256,
        defects: [
            {name: 'Новая подпись', processorSourceSha256: toSha256, fulcrumIds: ['f2', 'f1']},
        ],
    })
    change.processorSourceId = 8
    await expect(loadStandardDraft(node)).rejects.toThrow('Изменение версии не соответствует')
})

test.each([false, true])(
    'после открытия эталона добавили правило. Удаление последнего назначения %s',
    async (remove) => {
        const {card, request} = editorTransport()
        const fromSha256 = '1'.repeat(64)
        const toSha256 = '2'.repeat(64)
        const ds = {
            id: 'ds',
            nativeWorkingDsId: 'ds',
            processorSourceId: 7,
            processorSourceSha256: fromSha256,
            block: 'b',
            fulcrumIds: ['f2', 'f1'],
        }
        card.snapshot.defects = [ds]
        const {details, draft, images} = await loadStandardDraft(node)
        draft.possible_defects = remove ? [] : [{...ds, name: 'Правка'}]
        request.mockImplementationOnce(async (args, parse) => {
            expect(args.method).toBe(apiMethods.getEtalon)
            return parse({
                ...card,
                assignmentVersionChanges: [{id: ds.id, processorSourceId: 7, fromSha256, toSha256}],
            })
        })
        const saved = await saveStandardDraft(node, details, draft, images)
        expect(saved.draft.possible_defects).toEqual(
            remove ? [] : [{...ds, name: 'Правка', processorSourceSha256: toSha256}],
        )
        expect(draft.possible_defects).toEqual(remove ? [] : [{...ds, name: 'Правка'}])
        expect(request.mock.calls[2]![0].data).toMatchObject({expectedGraphSha256: toSha256})
        expect(
            request.mock.calls.filter(([args]) => args.method === apiMethods.saveEtalon),
        ).toHaveLength(1)
    },
)

test.each([true, false])(
    'при смене номера опоры переход самостоятельного ДС подтверждён сервером %s',
    async (confirmed) => {
        const {card, request} = editorTransport()
        const change = {
            id: 'independent',
            processorSourceId: 7,
            fromSha256: 'A'.repeat(64),
            toSha256: 'B'.repeat(64),
        }
        const state = {
            id: change.id,
            blockId: 'b',
            fulcrumIds: ['f2'],
            processorSourceId: 7,
            processorSourceSha256: change.fromSha256,
        }
        Object.assign(card.snapshot, {
            diesEditableDiagnosticStatesV1: {contractVersion: 1, items: [state]},
        })
        const {details, draft, images} = await loadStandardDraft(node)
        const edited = patchItem(draft, 'fulcrums', 'f2', 'number', '7')
        request.mockImplementationOnce(async (args, parse) => {
            expect(args.method).toBe(apiMethods.saveEtalon)
            card.revision++
            Object.assign(card.snapshot.configuration, {fulcrums: edited.fulcrums})
            state.processorSourceSha256 = change.toSha256
            return parse({
                ...card,
                changed: true,
                databaseWritePerformed: true,
                independentVersionChanges: confirmed ? [change] : [],
            })
        })
        const result = await saveStandardDraft(node, details, edited, images).then(
            (saved) => saved.details.revision,
            (error: unknown) => (error instanceof AggregateReloadRequiredError ? 'reload' : error),
        )
        expect(result).toBe(confirmed ? 2 : 'reload')
    },
)

test.each(['add', 'replace'])('смена версии не подтверждает новый выбор %s', async (action) => {
    const {card, request} = editorTransport()
    const ds = {
        id: 'ds',
        block: 'b',
        nativeWorkingDsId: 'ds',
        processorSourceId: 7,
        processorSourceSha256: 'A'.repeat(64),
    }
    card.snapshot.defects = [ds]
    const change = {
        id: ds.id,
        processorSourceId: 7,
        fromSha256: ds.processorSourceSha256,
        toSha256: 'B'.repeat(64),
    }
    Object.assign(card, {assignmentVersionChanges: [change]})
    const {details, draft, images} = await loadStandardDraft(node)
    const [row] = nestedItems(draft.possible_defects)
    draft.possible_defects =
        action === 'add'
            ? [row, {id: 'new', block: 'b', diag_state_id: 12, fulcrumIds: ['f1']}]
            : [{...row, selectedProcessorSourceId: 8}]
    change.toSha256 = 'C'.repeat(64)
    await expect(saveStandardDraft(node, details, draft, images)).rejects.toBeInstanceOf(
        AggregateConflictError,
    )
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.saveEtalon)).toBe(false)
})

test('два окна сохраняют только собственную ревизию, второе сохраняет ввод при конфликте', async () => {
    const {card, request} = editorTransport()
    const first = await loadStandardDraft(node)
    const second = await loadStandardDraft(node)
    first.draft.blocks[0]!.name = 'Первое'
    second.draft.blocks[0]!.name = 'Второе'
    const saved = await saveStandardDraft(node, first.details, first.draft, first.images)
    expect(saved.details.revision).toBe(2)
    expect(saved.draft.blocks[0]).toMatchObject({name: 'Первое', custom: 7})
    await expect(
        saveStandardDraft(node, second.details, second.draft, second.images),
    ).rejects.toBeInstanceOf(AggregateConflictError)
    expect(card.snapshot.configuration.blocks[0]!.name).toBe('Первое')
    expect(second.draft.blocks[0]!.name).toBe('Второе')
    expect(second.details.revision).toBe(1)
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
        apiMethods.getEtalon,
        apiMethods.getEtalon,
        apiMethods.saveEtalon,
        apiMethods.getEtalon,
        apiMethods.saveEtalon,
    ])
    expect(request.mock.calls.every(([args]) => args.iface === apiIfaces.unit)).toBe(true)
    expect(request.mock.calls[2]![0].data).toEqual({
        etalonId: 20,
        expectedRevision: 1,
        configuration: {blocks: saved.draft.blocks},
    })
    expect(request.mock.calls[4]![0].data).toMatchObject({etalonId: 20, expectedRevision: 1})
})

test('переносит разметку и обновляет только изменённый рисунок и номер задающего вала', async () => {
    const {card, request} = editorTransport()
    const {draft, details, images} = await loadStandardDraft(node)
    expect(draft.shafts[1]).toEqual(card.snapshot.markup)
    draft.shafts[0]!.number = '7'
    draft.shafts[1]!._texts = []
    const saved = await saveStandardDraft(node, details, draft, {...images, functional: ''})
    expect(request.mock.calls[1]![0].data).toEqual({
        etalonId: 20,
        expectedRevision: 1,
        images: {functional: ''},
        properties: {masterShaftNo: 7},
        configuration: {shafts: draft.shafts},
    })
    expect(saved.details.snapshot.properties).toMatchObject({masterShaftNo: 7, monitoring: true})
    expect(saved.images).toEqual({...images, functional: ''})
    expect(saved.draft.shafts).toEqual(draft.shafts)
    expect(saved.draft.shafts[1]).toMatchObject({
        _texts: [],
        _fulcrum_placements: {f1: {number: 1}},
    })
})

test('при потере ответа не повторяет запись, результат виден после чтения', async () => {
    const {request} = editorTransport()
    const {draft, details, images} = await loadStandardDraft(node)
    const transport = request.getMockImplementation()!
    request.mockImplementationOnce(async (args, parse) => {
        await transport(args, parse)
        throw Error('TIMEOUT')
    })
    await expect(
        saveStandardDraft(node, details, draft, {...images, cinematic: ''}),
    ).rejects.toBeInstanceOf(AggregateReloadRequiredError)
    expect((await loadStandardDraft(node)).images.cinematic).toBe('')
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
        apiMethods.getEtalon,
        apiMethods.saveEtalon,
        apiMethods.getEtalon,
    ])
})

test('при отличии повторного чтения от ответа записи результат не подтверждён', async () => {
    const {card, request} = editorTransport()
    const {draft, details, images} = await loadStandardDraft(node)
    const transport = request.getMockImplementation()!
    request.mockImplementationOnce(async (args, parse) => {
        const answer = await transport(args, parse)
        card.snapshot.configuration.blocks[0]!.name = 'Подмена'
        return answer
    })
    await expect(
        saveStandardDraft(node, details, draft, {...images, cinematic: ''}),
    ).rejects.toBeInstanceOf(AggregateReloadRequiredError)
})

test('отказ из-за версии правил оставляет назначения в черновике', async () => {
    const {request} = editorTransport()
    const {draft, details, images} = await loadStandardDraft(node)
    draft.possible_defects = [{id: 'd', fulcrumIds: ['f2', 'f1']}]
    request.mockRejectedValueOnce(new ApiResponseError('ASSIGNMENT_GRAPH_STALE'))
    await expect(saveStandardDraft(node, details, draft, images)).rejects.toThrow(
        /версия справочника/,
    )
    expect(draft.possible_defects).toEqual([{id: 'd', fulcrumIds: ['f2', 'f1']}])
    expect(request).toHaveBeenCalledTimes(2)
})

test('не открывает вложенные элементы как поддерживаемый формат', () => {
    const card = editorCard()
    Object.assign(card.snapshot.configuration.blocks[0]!, {shafts: [{id: 's'}]})
    expect(() => fromStandard(card)).toThrow(/вложенн/i)
})

test('записывает опору в fulcrum без изменения модели и исходного эталона', () => {
    const card = editorCard()
    const draft = fromStandard(card)
    expect(draft.bearings).toEqual([{id: 'br', fulcrum: 'f1', catalogItemId: 15}])
    draft.bearings = [{id: 'br', fulcrumId: 'f2', catalogItemId: 15}]
    expect(toStandard(card, draft, card.snapshot.images).configuration?.bearings).toEqual([
        {id: 'br', fulcrum: 'f2', catalogItemId: 15},
    ])
    expect(card.snapshot.configuration.bearings[0]).toEqual({
        id: 'br',
        fulcrumId: 'f1',
        catalogItemId: 15,
    })
    draft.bearings = [{id: 'br', fulcrumId: 'f1', fulcrum: 'other'}]
    expect(() => toStandard(card, draft, card.snapshot.images)).toThrow(/разные опоры/)
})
