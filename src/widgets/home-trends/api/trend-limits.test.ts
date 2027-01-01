import {expect, it, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {getTrendLimits} from './trend-limits'

it('получает верхние уставки по номеру маршрута и отбрасывает неоднозначные строки', async () => {
    const parameter = {name: 'R', pointNo: 2, targetNo: 0, blockName: 'Блок', limit: 60}
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_command, parse) =>
        parse({strength: 4, parameters: [parameter]}),
    )
    const result = await getTrendLimits(8, 71)
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getTrendLimits,
            data: {uid: 8, diagnosticRouteId: 71},
        },
        expect.any(Function),
    )
    expect(result.strength).toBe(4)
    expect(result.values.get(JSON.stringify(['R', 2, 0, 'Блок']))).toBe(60)
    request.mockImplementationOnce(async (_command, parse) =>
        parse({strength: 4, parameters: [parameter, {...parameter, limit: 10}]}),
    )
    await expect(getTrendLimits(8, 71)).rejects.toThrow('Неоднозначная уставка')
    request.mockRestore()
})
