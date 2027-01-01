import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {fulcrumApi} from '../api/fulcrum-api'
import {blockPictures} from '../utils/block-pictures'

afterEach(() => vi.restoreAllMocks())

const small = {fileName: 's.bmp', bitsBase64: 'YQ=='}
const other = {id: 'b', placement: {functional: '(10, 20)(90, 60)'}}
const first = {id: 'a', diesBlockPicturesV1: {small, cinematic: 'old'}}
const original = {
    id: 1,
    deleted_at: null,
    name: 'Двигатель',
    blocks: [first, other],
    shafts: [],
    fulcrums: [],
    transmissions: [],
}

test('общее изображение не становится изображением блока, явное снятие перекрывает присваивание', () => {
    const unit = {
        ...original,
        images: {functional: 'shared'},
        dies_etalon_full_assignment: {
            blockSchemes: [{blockId: 'a', role: 'kinematic', bitmap: small}],
            icons: [{blockId: 'a', scope: 'block', size: 'small', bitmap: small}],
        },
    }
    const copy = {
        ...original,
        dies_editable_pictures: unit.dies_etalon_full_assignment,
    }
    expect(blockPictures(copy, {id: 'a', diesBlockPicturesV1: {cinematic: null}})).toEqual({
        cinematic: null,
    })
    expect(blockPictures(unit, other)).toEqual({})
    expect(blockPictures(unit, {id: 'a'})).toMatchObject({
        cinematic: 'data:image/bmp;base64,YQ==',
    })
    expect(
        blockPictures(unit, {id: 'a', diesBlockPicturesV1: {small: null, cinematic: null}}),
    ).toEqual({cinematic: null})
})

test.each([true, false])(
    'передаёт только изменённый ресурс и подтверждает его чтением, запись %s',
    async (confirmed) => {
        vi.spyOn(fulcrumApi, 'prepare').mockResolvedValue({} as never)
        const changed = {...first, diesBlockPicturesV1: {cinematic: null}}
        const draft = {...original, blocks: [changed, other]}
        let written = false
        const requests = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
            if (args.method === apiMethods.getList)
                return parse([written && confirmed ? draft : original])
            if (args.method === apiMethods.update) {
                written = true
                return parse({id: 1})
            }
            throw Error('Неожиданный запрос')
        })
        const save = aggregateDraftApi.save(original, draft)
        const result = await save.catch((failure: Error) => failure.message)
        const missing = expect.stringContaining('не удалось перечитать')
        expect(result).toMatchObject(confirmed ? [{blocks: draft.blocks}] : missing)
        expect(
            requests.mock.calls.find(([r]) => r.method === apiMethods.update)?.[0].data,
        ).toMatchObject({
            blocks: [{id: 'a'}, other],
            blockPictureEdits: [{blockId: 'a', kind: 'cinematic', expected: 'old', value: null}],
        })
    },
)
