import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {manualStandardRepository, standardRouteErrorMessage} from './manual-standard-repository'

afterEach(() => vi.restoreAllMocks())

test.each([
    ['FALCON_STANDARD_SPECIAL_SPIN_REQUIRED', 'частоту вращения'],
    ['FALCON_STANDARD_CONFIGURATION_INVALID: master.maxSpeed', 'уставка виброскорости'],
    ['FALCON_STANDARD_CONFIGURATION_INVALID: bearings.kind', 'тип и модель подшипника'],
])('объясняет причину отказа в формировании Falcon (%s)', (code, detail) => {
    expect(standardRouteErrorMessage(new Error(code))).toContain(detail)
})

test('предпросмотр и сохранение передают серверные отпечатки и подтверждение', async () => {
    const hash = 'A'.repeat(64)
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.previewStd510StandardRoute)
            return parse({
                uid: 12,
                measureRouteId: 8,
                routeKind: 'MAIN',
                readOnly: true,
                sourceSemanticSha256: hash,
                planSemanticSha256: hash,
                items: [{id: -1}],
                plannedMeasureRoute: {uid: 12, id: 8, targetDeviceTypeCode: 22, items: [{id: -1}]},
            })
        return parse({success: true, exactReadback: true, measureRouteId: 8})
    })
    const plan = await manualStandardRepository.preview('STD510', 12, 8, 'MAIN', () => true)
    await manualStandardRepository.apply(plan, () => true)
    expect(request.mock.calls[1]![0].data).toEqual({
        uid: 12,
        measureRouteId: 8,
        routeKind: 'MAIN',
        expectedSourceSemanticSha256: hash,
        expectedPlanSemanticSha256: hash,
        confirmReplace: true,
    })
})

test('при неподтверждённой записи не считает результат успешным', async () => {
    const hash = 'A'.repeat(64)
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({success: true, exactReadback: false, measureRouteId: 8}),
    )
    await expect(
        manualStandardRepository.apply(
            {
                family: 'STD510',
                uid: 12,
                measureRouteId: 8,
                routeKind: 'MAIN',
                sourceSemanticSha256: hash,
                planSemanticSha256: hash,
                items: [{id: -1}],
                plannedMeasureRoute: {uid: 12, id: 8, targetDeviceTypeCode: 22, items: [{id: -1}]},
            },
            () => true,
        ),
    ).rejects.toThrow(/.+/)
})

test('предпросмотр полной замены от старого API не принимается как добавление группы', async () => {
    const hash = 'A'.repeat(64)
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            uid: 12,
            measureRouteId: 8,
            routeKind: 'MAIN',
            readOnly: true,
            sourceSemanticSha256: hash,
            planSemanticSha256: hash,
            items: [{id: -1}],
            plannedMeasureRoute: {uid: 12, id: 8, targetDeviceTypeCode: 22, items: [{id: -1}]},
        }),
    )
    await expect(
        manualStandardRepository.preview('STD510', 12, 8, 'MAIN', () => true, {fulcrumNo: 3}),
    ).rejects.toThrow('Сервер не подтвердил добавление в выбранную группу.')
    expect(request).toHaveBeenCalledTimes(1)
})
