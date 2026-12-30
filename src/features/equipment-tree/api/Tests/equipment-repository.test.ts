import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {equipmentRepository, getEquipmentDiagnosticLevels} from '../equipment-repository'
import {unitFixture, placementFixture} from './__fixtures__/equipment'
afterEach(() => vi.restoreAllMocks())
test('загружает список с неполной конфигурацией блока', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
        parse([{...unitFixture, blocks: [{id: 'b1', first_fulcrum: '1'}]}]),
    )
    expect(await equipmentRepository.getUnits()).toHaveLength(1)
})

test('запрашивает реальные интерфейсы API и проверяет payload', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (request, parse) =>
            parse({rows: [request.iface === 'unit' ? unitFixture : placementFixture]}),
        )
    expect(await equipmentRepository.getPlacements()).toHaveLength(1)
    expect(await equipmentRepository.getUnits()).toHaveLength(1)
    expect(request).toHaveBeenNthCalledWith(
        1,
        {iface: 'unitPlacement', method: 'getList'},
        expect.any(Function),
    )
    expect(request).toHaveBeenNthCalledWith(
        2,
        {iface: 'unit', method: 'getList'},
        expect.any(Function),
    )
})

test('объединяет видимые строки и сопоставляет состояния по uid, включая пропуски', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse([
            {
                uid: 9,
                contractVersion: 1,
                available: true,
                imageIndex: 2,
                strengthLevel: 1,
                probabilityLevel: 1,
                diagnosisRunId: '4',
                latestPersistedDiagnosisTimestamp: '2026-12-27T00:00:00Z',
            },
        ]),
    )
    const scope = {}
    const result = await Promise.all([8, 9].map((uid) => getEquipmentDiagnosticLevels(uid, scope)))
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0]?.[0].data).toEqual({uids: [8, 9], latestDiagnosisOnly: true})
    expect(result[0]).toBeNull()
    expect(result[1]?.uid).toBe(9)
})
