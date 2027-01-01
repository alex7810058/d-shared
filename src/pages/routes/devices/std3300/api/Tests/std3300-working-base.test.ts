import {createHash} from 'node:crypto'

import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {parseRoutes} from '../../../../api/parsers'
import {
    std3300WorkingBase as repository,
    Std3300WorkingBaseUncertainError,
} from '../std3300-working-base'

const config = {
    special: {
        deviceType: 'Falcon',
        fulcrumNo: 3,
        direction: 'Vert',
        inputKind: 'Signal',
        mode: 'Ordinary',
    },
}
const target = {
    id: 8,
    uid: 12,
    routeTypeId: 2,
    name: 'Обход',
    routeContractVersion: 5,
    deviceSnapshot: null,
    targetDeviceTypeCode: 18,
    deviceExtension: {kind: 'STD3300', contractVersion: 1, config: {usedChannels: 1}},
    items: [{id: 90, tagAddr: '90', enabled: true, sortOrder: 0, measurementConfig: config}],
}
const source = {
    ...target,
    id: 9,
    uid: 13,
    routeTypeId: 3,
    deviceSnapshot: {deviceType: 'Falcon'},
    deviceExtension: null,
    items: [{...target.items[0]!, id: 80}],
}
const shown = parseRoutes([target], 12)[0]!
function setup() {
    let saved = false
    return vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getDiagnosticConcreteUnitConfiguration)
            return parse({
                uid: 12,
                format: 'legacy-dies-concrete-unit-configuration',
                schemaVersion: 1,
                configurationJson: JSON.stringify({legacyNumFulcrums: 2}),
            })
        if (request.method === apiMethods.putMeasureRoute) {
            saved = true
            return parse({})
        }
        const uid = (request.data as {uid: number}).uid
        return parse(
            uid === 13
                ? [source]
                : [
                      saved
                          ? {...target, items: [{...source.items[0]!, id: 100, tagAddr: '100'}]}
                          : target,
                  ],
        )
    })
}
afterEach(() => vi.restoreAllMocks())

test('подготавливает отдельные SHA и копирует состав со снимка без самого снимка', async () => {
    const request = setup()
    const plan = await repository.prepare(shown, 13, 9)
    expect(plan.items).toEqual([{id: -1, enabled: true, sortOrder: 0, measurementConfig: config}])
    expect(plan.contract.outOfRangeSourceFulcrums).toEqual([3])
    const stable =
        '{"special":{"deviceType":"Falcon","direction":"Vert","fulcrumNo":3,"inputKind":"Signal","mode":"Ordinary"}}'
    expect(plan.contract.expectedSourceSemanticSha256).toBe(
        createHash('sha256')
            .update('1|' + stable)
            .digest('hex')
            .toUpperCase(),
    )
    await expect(repository.apply(plan, false)).rejects.toThrow('Подтвердите')
    expect(
        request.mock.calls.filter(([call]) => call.method === apiMethods.putMeasureRoute),
    ).toHaveLength(0)
    await expect(repository.apply(plan, true)).resolves.toMatchObject({id: 8, items: [{id: 100}]})
    const sent = request.mock.calls.find(([call]) => call.method === apiMethods.putMeasureRoute)![0]
        .data
    expect(sent).toMatchObject({
        std3300SemanticRouteWorkingBaseReplace: {contractVersion: 2, outOfRangeConfirmed: true},
        measureRoute: {id: 8, items: plan.items},
    })
    expect((sent as {measureRoute: object}).measureRoute).not.toHaveProperty('deviceSnapshot')
})

test('объясняет расчётные зависимости при отказе сервера', async () => {
    const request = setup()
    const plan = await repository.prepare(shown, 13, 9)
    request.mockRejectedValueOnce(new ApiResponseError('referenced by diagnosis_route_item'))
    await expect(repository.apply(plan, true)).rejects.toThrow('расчётным маршрутом')
})

test('после потери ответа проверяет сохранение чтением без повторной записи', async () => {
    const request = setup()
    const plan = await repository.prepare(shown, 13, 9)
    request.mockRejectedValueOnce(new Error('TIMEOUT'))
    await expect(repository.apply(plan, true)).rejects.toBeInstanceOf(
        Std3300WorkingBaseUncertainError,
    )
    const calls = request.mock.calls.filter(
        ([call]) => call.method === apiMethods.putMeasureRoute,
    ).length
    await expect(repository.verify(plan)).rejects.toBeInstanceOf(Std3300WorkingBaseUncertainError)
    expect(
        request.mock.calls.filter(([call]) => call.method === apiMethods.putMeasureRoute),
    ).toHaveLength(calls)
})
