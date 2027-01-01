import {QueryClient} from '@tanstack/react-query'
import {beforeEach, expect, test, vi} from 'vitest'

import type {getUnitList} from '@/shared/api/unit-list'

import {decodeRouteTaskMrs, encodeRouteTaskMrs} from '../../utils/route-task-mrs'
import type {dataImportRepository} from '../data-import-repository'
import {createRouteTaskMrs, resolveRouteTaskMrs} from '../route-task-mrs-catalog'

const {getUnits, getRoutes, getRouteTypes} = vi.hoisted(() => ({
    getUnits: vi.fn<typeof getUnitList>(),
    getRoutes: vi.fn<typeof dataImportRepository.getRoutes>(),
    getRouteTypes: vi.fn<typeof dataImportRepository.getRouteTypes>(),
}))
vi.mock('@/shared/api/unit-list', () => ({getUnitList: getUnits}))
vi.mock('../data-import-repository', () => ({dataImportRepository: {getRoutes, getRouteTypes}}))
const units = [
    {id: 1, unitid: 'A', name: 'Первый'},
    {id: 2, unitid: 'B', name: 'Второй'},
]
const route = (id: number, uid: number, routeTypeId = 1) => ({
    id,
    uid,
    routeTypeId,
    name: 'Маршрут',
    functionCount: 1,
})
beforeEach(() => {
    getUnits.mockReset().mockResolvedValue(units)
    getRouteTypes.mockReset().mockResolvedValue([{id: 1, name: 'Основной'}])
    getRoutes
        .mockReset()
        .mockImplementation(async (uid, type) => (type === 16 ? [route(uid + 10, uid)] : []))
})
test('восстанавливает порядок и запрашивает только маршруты Falcon', async () => {
    const result = await resolveRouteTaskMrs(
        {
            format: 'legacy',
            name: 'Задание',
            routes: [
                {unitCode: 'B', type: 0},
                {unitCode: 'A', type: 0},
            ],
        },
        new QueryClient(),
        () => true,
        16,
    )
    expect(result.entries.map(({uid, measureRouteId}) => [uid, measureRouteId])).toEqual([
        [2, 12],
        [1, 11],
    ])
    expect(getRoutes.mock.calls).toEqual([
        [2, 16],
        [1, 16],
    ])
})

test('восстанавливает контур по агрегату без чтения его маршрутов', async () => {
    const result = await resolveRouteTaskMrs(
        {
            format: 'legacy',
            name: 'Задание',
            routes: [{unitCode: 'B', type: 3, mode: 31, pointNo: 2}],
        },
        new QueryClient(),
        () => true,
        16,
    )
    expect(result.entries).toMatchObject([{uid: 2, kind: 'contour', mode: 31, pointNo: 2}])
    expect(getRoutes).not.toHaveBeenCalled()
})

test('сохраняет контур без маршрута и восстанавливает его из файла', async () => {
    const client = new QueryClient()
    const task = {
        name: 'Задание',
        entries: [
            {
                kind: 'contour' as const,
                uid: 2,
                unitName: 'Второй',
                routeName: 'КД опоры №2',
                functionCount: 13,
                mode: 31 as const,
                pointNo: 2,
            },
        ],
    }
    const {bytes, legacyCompatible} = await createRouteTaskMrs(task, client, () => true, 16)
    expect(legacyCompatible).toBe(true)
    expect(new TextDecoder('windows-1251').decode(bytes)).toContain('КД-оп2:13>#2')
    const restored = await resolveRouteTaskMrs(
        decodeRouteTaskMrs(bytes, {allowContours: true}),
        client,
        () => true,
        16,
    )
    expect(restored.entries).toMatchObject([{kind: 'contour', uid: 2, mode: 31, pointNo: 2}])
    expect(getRoutes).not.toHaveBeenCalled()
})
test('отклоняет несколько маршрутов одного типа вместо произвольного выбора', async () => {
    getRoutes.mockResolvedValue([route(11, 1), route(12, 1)])
    await expect(
        resolveRouteTaskMrs(
            {format: 'legacy', name: 'Задание', routes: [{unitCode: 'A', type: 0}]},
            new QueryClient(),
            () => true,
            16,
        ),
    ).rejects.toThrow(/несколькими/)
})
test('не восстанавливает точную ссылку, отсутствующую среди маршрутов Falcon', async () => {
    await expect(
        resolveRouteTaskMrs(
            {format: 'diezre', name: 'Задание', routes: [{uid: 1, measureRouteId: 99}]},
            new QueryClient(),
            () => true,
            16,
        ),
    ).rejects.toThrow(/не найден/)
    expect(getRoutes).toHaveBeenCalledWith(1, 16)
})

test('отклоняет точный ID, если его тип расходится со строкой Legacy', async () => {
    getRouteTypes.mockResolvedValue([
        {id: 1, name: 'Основной'},
        {id: 2, name: 'Специальный'},
    ])
    getRoutes.mockResolvedValue([route(11, 1, 2)])
    const {bytes} = encodeRouteTaskMrs(
        {name: 'Задание', routes: [{uid: 1, measureRouteId: 11, unitCode: 'A'}]},
        ['A - Pump<0>'],
    )
    await expect(
        resolveRouteTaskMrs(decodeRouteTaskMrs(bytes), new QueryClient(), () => true, 16),
    ).rejects.toThrow('Части состава .mrs противоречат друг другу')
})
