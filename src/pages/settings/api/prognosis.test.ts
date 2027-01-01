import {expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {getPrognosisSettings} from './prognosis'

test('чтение стартового профиля показывает фактические числа INI независимо от диапазона редактирования', async () => {
    const profile = {minPrb: 0.65, maxStrength: 6, maxDepth: 365, maxInterval: 100}
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        expect(command).toEqual({
            iface: apiIfaces.diaes,
            method: apiMethods.getPrognosisSettings,
            data: {},
        })
        return parse(profile)
    })
    try {
        expect(await getPrognosisSettings()).toEqual(profile)
        profile.maxDepth = 3.1
        await expect(getPrognosisSettings()).rejects.toThrow(
            'Не удалось прочитать параметры прогноза',
        )
    } finally {
        request.mockRestore()
    }
})
