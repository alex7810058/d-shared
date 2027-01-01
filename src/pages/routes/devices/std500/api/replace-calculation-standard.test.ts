import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {replaceCalculationStandard} from './replace-calculation-standard'

afterEach(() => vi.restoreAllMocks())

const target = {
    uid: 1389,
    measureRouteId: 7103,
    diagnosticRouteId: 7104,
    expectedRevision: 'A'.repeat(64),
}

function mockReplacement(replacementFamily?: string) {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) =>
        parse({
            uid: target.uid,
            measureRouteId: target.measureRouteId,
            diagnosticRouteId: target.diagnosticRouteId,
            replaced: true,
            replacementFamily,
        }),
    )
    request.mockImplementationOnce(async (_request, parse) =>
        parse([
            {
                id: target.diagnosticRouteId,
                uid: target.uid,
                routeContractVersion: 5,
                items: [{id: 42}],
                measureRouteId: target.measureRouteId,
                std510CalculationStandard: true,
                standardCalculationRevision: 'B'.repeat(64),
            },
        ]),
    )
    return request
}

test('перечитывает расчёт и сверяет новый профиль, подтверждённый API', async () => {
    const request = mockReplacement('STD510')

    await expect(replaceCalculationStandard(target, 'STD500', () => true)).resolves.toMatchObject({
        id: target.diagnosticRouteId,
    })
    expect(request).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({method: apiMethods.getDiagnosticRoutes}),
        expect.any(Function),
        expect.any(Object),
    )
})

test('отклоняет профиль, который изменился без подтверждения API', async () => {
    mockReplacement()

    await expect(replaceCalculationStandard(target, 'STD500', () => true)).rejects.toThrow(
        'Не удалось подтвердить состав',
    )
})
