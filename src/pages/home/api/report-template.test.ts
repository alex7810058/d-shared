import {afterEach, expect, it, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {resolveReportId} from './report-template'

afterEach(() => {
    vi.restoreAllMocks()
})

it.each([
    [3, 3],
    [2, 2],
    [-1, 1],
    [0, 1],
    [12, 1],
])('для шаблона агрегата %i выбирает %i', async (reportId, expected) => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            id: 9,
            properties: {reportId},
            reportOptions: [{id: -1}, {id: 1}, {id: 2}, {id: 3}],
        }),
    )
    await expect(resolveReportId(9)).resolves.toBe(expected)
})

it('не подменяет отсутствующий первый профиль и данные чужой машины', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            id: 9,
            properties: {reportId: -1},
            reportOptions: [{id: 2}],
        }),
    )
    await expect(resolveReportId(9)).rejects.toThrow('в свойствах агрегата')
    await expect(resolveReportId(10)).rejects.toThrow('другого агрегата')
})

it('не отправляет протокол по произвольному шаблону при неполном ответе', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({id: 9, properties: {reportId: 3}}),
    )
    await expect(resolveReportId(9)).rejects.toThrow('настройки шаблона агрегата')
})
