import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {getBlockRepairs, setBlockRepairs} from './block-repairs'

const record = {
    uid: 8,
    firstDiagnosisDate: '2024-03-01',
    lastRepairDate: '2024-02-29',
    blocks: [
        {blockId: 'a', blockName: 'Насос', repairDate: '2024-02-29'},
        {blockId: 'b', blockName: 'Насос', repairDate: null},
    ],
}

afterEach(() => {
    vi.restoreAllMocks()
})

test('одноимённые блоки сохраняют собственную дату и исходное значение для проверки конфликта', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_, parse) => parse(record))
    const result = await getBlockRepairs(8)
    request.mockImplementationOnce(async (_, parse) => parse(record))
    await setBlockRepairs(result, new Map([['b', '2024-01-30']]))
    expect(request.mock.calls[1]?.[0]).toEqual({
        iface: apiIfaces.diaes,
        method: apiMethods.setBlockRepairDates,
        data: {
            uid: 8,
            utcOffsetMinutes: -new Date().getTimezoneOffset(),
            blocks: [
                {blockId: 'a', expectedRepairDate: '2024-02-29', repairDate: '2024-02-29'},
                {blockId: 'b', expectedRepairDate: null, repairDate: '2024-01-30'},
            ],
        },
    })
})
test.each([
    {uid: 9},
    {blocks: [record.blocks[0], record.blocks[0]]},
    {firstDiagnosisDate: '2026-02-29'},
])('отклоняет чужой агрегат, неоднозначный блок и невозможную дату %o', async (patch) => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, parse) =>
        parse({...record, ...patch}),
    )
    await expect(getBlockRepairs(8)).rejects.toThrow(Error)
})
