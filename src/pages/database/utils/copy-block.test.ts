import {afterEach, test, expect, vi} from 'vitest'

import {schemeElements} from '@/entities/aggregate'
import {apiMethods} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {pasteBlock} from '../api/paste-block'
import {mockShaftApi, original} from '../Tests/fixtures/middle-shaft'
import {workingPropertiesUnit} from '../Tests/fixtures/working-properties'
import {copyBlock} from './copy-block'
import {nestedItems} from './nested-elements'
import {schemeObject} from './scheme-object'

afterEach(() => vi.restoreAllMocks())

test('при вставке не восстанавливает снятое назначение и не задаёт активность отсутствующему правилу', async () => {
    const source = {
        ...original,
        possible_defects: [
            {
                id: 'd',
                block: 'b',
                diag_state_id: 29,
                nativeAssignmentRemoved: true,
                fulcrumIds: ['f1'],
            },
        ],
    }
    mockShaftApi(false, source)
    const rows = await pasteBlock({unitId: 12, blockId: 'b'}, 12, () => true)
    const copy = nestedItems(aggregateDraftApi.parse(rows, 12).possible_defects).at(-1)!
    expect(copy.nativeAssignmentRemoved).toBe(true)
    expect(copy).not.toHaveProperty('is_active')
})

test('вставка блока без дефектов останавливается, если при подготовке изменилась передача получателя', async () => {
    const source = {...original, bearings: [], possible_defects: []}
    const {request} = mockShaftApi(false, {
        ...source,
        transmissions: source.transmissions.map((t) => ({...t, ratio: 3})),
    })
    vi.spyOn(aggregateDraftApi, 'read').mockResolvedValueOnce([
        {...source, blockCopySnapshot: 'a'.repeat(64)},
    ])
    await expect(pasteBlock({unitId: 12, blockId: 'b'}, 12, () => true)).rejects.toThrow('изменил')
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('при копировании внутри агрегата выбирает ведущий вал по старому номеру, опоры и назначения — из копии', () => {
    const pictures = {
        functional: 'data:image/png;base64,ZWY=',
        cinematic: 'data:image/png;base64,ZWc=',
    }
    const placement = {functional: '5,7,20,20'}
    const source = {
        ...original,
        blocks: [{...original.blocks[0]!, diesBlockPicturesV1: pictures}],
        shafts: [
            ...original.shafts,
            {id: '__fp__', _fulcrum_placements: {f1: {placement}}, _dies_copy_route_slots_v1: [1]},
        ],
        supplements: [{id: 'w', shaft: 's2', type: 'wheel', nblades: '8'}],
        possible_defects: [
            {
                ...original.possible_defects[0]!,
                nativeWorkingDsId: 'd1',
                processorSourceId: 22,
                processorSourceSha256: 'F'.repeat(64),
            },
        ],
    }
    const before = structuredClone(source)
    const result = copyBlock(source, 'b', source)
    const [s1, s2, s3] = result.shafts.slice(-3)
    const [f1, f2, , f4] = result.fulcrums.slice(-4)
    const [t1, t2] = result.transmissions.slice(-2)
    expect(s2).toMatchObject({
        drivingShaft: 's1',
        masterShaftId: 's1',
        transmission: t1!.id,
        transmissionId: t1!.id,
    })
    expect(t2).toMatchObject({
        master: 's2',
        slave: s3!.id,
        masterShaftId: 's2',
        slaveShaftId: s3!.id,
    })
    expect(f1).toMatchObject({shaft: s1!.id, number: 5})
    expect(result.blocks.at(-1)).toMatchObject({diesBlockPicturesV1: pictures})
    expect(result.shafts.find((row) => row.id === '__fp__')?._fulcrum_placements).toMatchObject({
        [f1!.id]: {placement},
    })
    expect(nestedItems(result.bearings).at(-1)).toMatchObject({fulcrum: f4!.id})
    expect(nestedItems(result.supplements).at(-1)).toMatchObject({shaft: s2!.id})
    const defect = nestedItems(result.possible_defects).at(-1)!
    expect(defect).toMatchObject({
        block: result.blocks.at(-1)!.id,
        fulcrumIds: [f4!.id, f2!.id, f1!.id],
        selectedProcessorSourceId: 22,
    })
    expect(defect.nativeWorkingDsId).toBeUndefined()
    expect(defect.processorSourceSha256).toBeUndefined()
    expect(source).toEqual(before)
})

test('свойства и копирование распознают ссылки blockId и shaftId', () => {
    const source = {
        ...original,
        shafts: [{id: 's', blockId: 'b', number: 1}],
        fulcrums: [{id: 'f', shaftId: 's', number: 1}],
        transmissions: [{id: 't', blockId: 'b'}],
        supplements: [{id: 'w', shaftId: 's'}],
        bearings: [],
        possible_defects: [],
    }
    for (const [kind, id] of [
        ['shaft', 's'],
        ['fulcrum', 'f'],
        ['transmission', 't'],
        ['supplement', 'w'],
    ] as const) {
        expect(schemeObject(source, {kind, id})?.block.id).toBe('b')
    }
    const copied = copyBlock(source, 'b', source)
    expect(copied.fulcrums).toHaveLength(2)
    expect(copied.fulcrums[1]?.shaftId).toBe(copied.shafts[1]?.id)
})

test('при вставке учитывает номера опор получателя из __fp__ и не теряет связь валов при отсутствии прежнего номера', () => {
    const target = {
        ...original,
        id: 19,
        shafts: [{id: '__fp__', _fulcrum_placements: {point: {number: 4}}}],
        fulcrums: [{id: 'point'}],
        blocks: [],
        bearings: [],
        possible_defects: [],
        transmissions: [],
    }
    const copied = copyBlock(original, 'b', target)
    expect(nestedItems(copied.possible_defects)[0]?.fulcrumIds).toContain('point')
    expect(copied.shafts[2]?.drivingShaft).toBe(copied.shafts[1]?.id)
})

test('при вставке в другой агрегат не переносит чужие служебные поля и посторонний блок', () => {
    const source = {
        ...workingPropertiesUnit,
        shafts: [...workingPropertiesUnit.shafts, {id: '__fp__', _dies_copy_route_slots_v1: [1]}],
    }
    const target = {...original, id: 19}
    const result = copyBlock(source, 'b', target)
    expect(result.blocks).toHaveLength(2)
    expect(result.blocks[1]).toMatchObject({name: 'Насос', first_shaft: '4', first_fulcrum: '5'})
    expect(result.shafts.some((row) => row.id === '__fp__')).toBe(false)
    expect(result.possible_defects).toEqual(target.possible_defects)
    expect(result.fulcrums.slice(0, 4)).toEqual(target.fulcrums)
})

test('при вставке через дерево сохраняет координаты обеих схем блока вместе с привязанным текстом', () => {
    const placement = {functional: '(20,30)(300,400)', cinematic: '(12%,25%)(80%,90%)'}
    const text = {
        id: 'note',
        block: 'b',
        text: 'Вход',
        placement: {functional: '(23,33)(50,45)', cinematic: '(20%,32%)(31%,40%)'},
    }
    const source = {
        ...original,
        blocks: [{...original.blocks[0]!, placement}],
        shafts: [...original.shafts, {id: '__fp__', _texts: [text]}],
    }
    const result = copyBlock(source, 'b', source)
    const copy = result.blocks.at(-1)!
    expect(copy.placement).toEqual(placement)
    expect(schemeElements(result, 'text').at(-1)).toMatchObject({
        block: copy.id,
        placement: text.placement,
    })
})

test('переносит текст исходного блока с новым идентификатором, без чужих и общих надписей', () => {
    const source = {
        ...workingPropertiesUnit,
        shafts: [
            ...workingPropertiesUnit.shafts,
            {
                id: '__fp__',
                _texts: [
                    {id: 'one', blockId: 'a', text: 'Двигатель'},
                    {id: 'two', block: 'b', text: 'Насос'},
                    {id: 'free', text: 'Общая'},
                ],
            },
        ],
    }
    const result = copyBlock(source, 'b', {...original, id: 19})
    const texts = schemeElements(result, 'text')
    expect(texts).toHaveLength(1)
    expect(texts[0]).toMatchObject({block: result.blocks.at(-1)?.id, text: 'Насос'})
    expect(texts[0]?.id).not.toBe('two')
})

test('при отсутствии версии источника блок не отправляется на запись', async () => {
    const {request} = mockShaftApi(false, original)
    vi.spyOn(aggregateDraftApi, 'read').mockResolvedValueOnce([original])
    await expect(pasteBlock({unitId: 12, blockId: 'b'}, 12, () => true)).rejects.toThrow('версию')
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('перестановка опор у источника прерывает вставку с объяснением', async () => {
    const {request} = mockShaftApi('BLOCK_COPY_SOURCE_CHANGED', original)
    await expect(pasteBlock({unitId: 12, blockId: 'b'}, 12, () => true)).rejects.toThrow(
        'Исходный агрегат изменился',
    )
    expect(request.mock.calls.filter(([args]) => args.method === apiMethods.update)).toHaveLength(1)
})
