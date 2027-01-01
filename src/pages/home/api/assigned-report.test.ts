import {afterEach, expect, it, vi} from 'vitest'

import {saveApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {getAssignedReportId} from './assigned-report'

const previous = useSessionStore.getState().user
afterEach(() => {
    vi.restoreAllMocks()
    useSessionStore.setState({user: previous})
})

function mockUnit(reportId: number, id = 42) {
    return vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        expect(command).toEqual({
            iface: apiIfaces.unit,
            method: apiMethods.getProperties,
            data: {id: 42},
        })
        return parse({
            id,
            properties: {reportId},
            reportOptions: [{id: -1}, {id: 1}, {id: 2}, {id: 3}],
        })
    })
}

it.each([
    [-1, 2],
    [0, 2],
    [3, 3],
    [1, 1],
])('назначение %i при форме по умолчанию 2 даёт %i', async (assigned, expected) => {
    useSessionStore.setState({user: {id: 813, login: 'test', name: 'Оператор'}})
    saveApplicationSettings(813, {defaultReportId: 2})
    mockUnit(assigned)
    expect(await getAssignedReportId(42)).toBe(expected)
})

it('берёт исходный профиль 1 без назначения и локальной настройки', async () => {
    useSessionStore.setState({user: {id: 814, login: 'other', name: 'Диагност'}})
    mockUnit(-1)
    expect(await getAssignedReportId(42)).toBe(1)
})

it('не подменяет незнакомую форму из старой базы и не меняет агрегат', async () => {
    const request = mockUnit(51)
    await expect(getAssignedReportId(42)).rejects.toThrow('Назначенный шаблон')
    expect(request).toHaveBeenCalledOnce()
})

it('отклоняет ответ для другого агрегата', async () => {
    mockUnit(2, 43)
    await expect(getAssignedReportId(42)).rejects.toThrow('другому агрегату')
})
