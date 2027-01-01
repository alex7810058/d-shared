import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {std510RouteExchange} from '../std510-route-exchange'

afterEach(() => vi.restoreAllMocks())

test('принимает дробную чувствительность из JSON-ответа Hub', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: true,
            deviceType: 'STD510',
            blockReasons: [],
            deviceReport: {
                success: true,
                uid: 12,
                measureRouteId: 8,
                routeName: 'Основной',
                pointCount: 1,
                planSha256: 'a'.repeat(64),
                deviceWritePerformed: false,
                sensitivitySupported: true,
                sensitivity: 12.6,
            },
        }),
    )
    await expect(
        std510RouteExchange.prepare({uid: 12, measureRouteId: 8, hubUid: 'hub', sensitivity: 12.6}),
    ).resolves.toMatchObject({input: {sensitivity: 12.6}})
})

test('не готовит запись с чувствительностью, если сервер не подтвердил поддержку', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: true,
            deviceType: 'STD510',
            blockReasons: [],
            deviceReport: {
                success: true,
                uid: 12,
                measureRouteId: 8,
                routeName: 'Основной',
                pointCount: 1,
                planSha256: 'a'.repeat(64),
                deviceWritePerformed: false,
            },
        }),
    )
    await expect(
        std510RouteExchange.prepare({uid: 12, measureRouteId: 8, hubUid: 'hub', sensitivity: 100}),
    ).rejects.toThrow('Сервер не подтвердил чувствительность')
})

test.each([
    {changed: 'порядок строк', error: 'Сервер подготовил другой состав задания'},
    {changed: 'название', error: 'Сервер подготовил задание с другим названием'},
])(
    'отклоняет ответ подготовки, в котором изменился параметр: $changed',
    async ({changed, error}) => {
        const selections = [
            {uid: 12, measureRouteId: 8},
            {uid: 15, measureRouteId: 9},
        ]
        vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
            parse({
                isSuccess: true,
                deviceType: 'STD510',
                blockReasons: [],
                deviceReport: {
                    success: true,
                    selections: changed === 'порядок строк' ? selections.toReversed() : selections,
                    routeName: changed === 'название' ? 'Другой обход' : 'Обход',
                    pointCount: 2,
                    planSha256: 'a'.repeat(64),
                    deviceWritePerformed: false,
                },
            }),
        )
        await expect(
            std510RouteExchange.prepare({selections, routeName: 'Обход', hubUid: 'hub'}),
        ).rejects.toThrow(error)
    },
)
