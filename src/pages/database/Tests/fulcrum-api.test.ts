import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {fulcrumApi} from '../api/fulcrum-api'

const unit = {
    id: 12,
    blocks: [{id: 'b'}],
    shafts: [{id: 's', block: 'b'}],
    fulcrums: [{id: 'f', shaft: 's', number: 4}],
}
const prepared = {
    contractVersion: 1,
    uid: 12,
    fulcrums: [{fulcrumId: 'f', blockId: 'b', number: 4}],
    fulcrumCount: 1,
    unitTopologyForSave: unit,
    warnings: [],
    databaseWritePerformed: false,
    deviceWritePerformed: false,
}

afterEach(() => vi.restoreAllMocks())

test('подготавливает опоры общего черновика без самостоятельной записи', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse(prepared))
    expect(await fulcrumApi.prepare(unit)).toMatchObject({
        uid: 12,
        fulcrums: prepared.fulcrums,
        unitTopologyForSave: {blocks: unit.blocks, shafts: unit.shafts, fulcrums: unit.fulcrums},
    })
    expect(request).toHaveBeenCalledExactlyOnceWith(
        {iface: apiIfaces.hub, method: apiMethods.prepareAggregateFulcrums, data: {unit}},
        expect.any(Function),
    )
})

test.each([{uid: 13}, {fulcrumCount: 2}])(
    'отклоняет несогласованный предпросмотр %j',
    async (patch) => {
        vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
            parse({...prepared, ...patch}),
        )
        await expect(fulcrumApi.prepare(unit)).rejects.toThrow('Некорректный предпросмотр')
    },
)
