import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi, RequestContextChangedError} from '@/shared/api'

import {std3300KindChangeRepository} from '../std3300-kind-change'

const sha = 'A'.repeat(64)
const planned = {
    id: 8,
    uid: 12,
    routeTypeId: 17,
    targetDeviceTypeCode: 18,
    items: [
        {
            id: 91,
            enabled: true,
            sortOrder: 0,
            measurementConfig: {
                special: {
                    deviceType: 'STD3300',
                    inputKind: 'Scalar',
                    mode: 'WavePeak',
                    fulcrumNo: 1,
                    direction: 'Vert',
                    units: 'Speed',
                },
            },
        },
    ],
}
const response = {
    success: true,
    readOnly: true,
    stage: 'std3300-function-kind-v1',
    uid: 12,
    measureRouteId: 8,
    targetItemId: 91,
    fromKind: 'Signal',
    toKind: 'Scalar',
    toMode: 'WavePeak',
    sourceSemanticSha256: sha,
    planSemanticSha256: sha,
    plannedMeasureRoute: planned,
    itemIdPreserved: true,
    deviceSnapshotPreserved: true,
    deviceIoStarted: false,
    databaseWriteCommandsSent: [],
    otherItemCountUnchanged: 0,
}
const ack = {
    ...response,
    phase: 'apply-readback',
    itemId: 91,
    originalItemCount: 1,
    exactReadback: true,
    databaseWriteCommandsSent: ['dies_route48_set_config'],
    deviceCommandsSent: [],
    automaticRetryAllowed: false,
    automaticResendAllowed: false,
}

afterEach(() => vi.restoreAllMocks())

test('предпросмотр и запись используют выбранную функцию и оба серверных SHA', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.previewStd3300FunctionKindChange) return parse(response)
        if (args.method === apiMethods.applyStd3300FunctionKindChange) return parse(ack)
        return parse([{...planned, routeContractVersion: 5}])
    })
    const {plan} = await std3300KindChangeRepository.preview(12, 8, 91, 'Scalar', 'WavePeak')
    const result = await std3300KindChangeRepository.apply(plan)
    expect(result.route.items[0]?.id).toBe(91)
    expect(request.mock.calls[1]?.[0].data).toEqual({
        uid: 12,
        measureRouteId: 8,
        itemId: 91,
        targetKind: 'Scalar',
        targetMode: 'WavePeak',
        expectedSourceSemanticSha256: sha,
        expectedPlanSemanticSha256: sha,
    })
})

test('потеря ответа записи приводит только к чтению, без повтора записи', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.previewStd3300FunctionKindChange) return parse(response)
        if (args.method === apiMethods.applyStd3300FunctionKindChange) throw new Error('timeout')
        return parse([{...planned, routeContractVersion: 5}])
    })
    const {plan} = await std3300KindChangeRepository.preview(12, 8, 91, 'Scalar', 'WavePeak')
    await expect(std3300KindChangeRepository.apply(plan)).resolves.toMatchObject({
        route: {id: 8},
        matches: true,
    })
    expect(
        request.mock.calls.filter(
            ([args]) => args.method === apiMethods.applyStd3300FunctionKindChange,
        ),
    ).toHaveLength(1)
})

test('подтверждает выбранную функцию по тому же чтению v5, которое возвращает редактору', async () => {
    const config = {usedChannels: 1, channelSensitivity1: 100, channelSensitivity2: 100}
    const durable = {...planned, std3300Editor: config}
    const editable = {
        ...planned,
        routeContractVersion: 5,
        deviceExtension: {kind: 'STD3300', contractVersion: 1, config},
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.previewStd3300FunctionKindChange)
            return parse({...response, plannedMeasureRoute: durable})
        if (args.method === apiMethods.applyStd3300FunctionKindChange) return parse(ack)
        const v5 =
            typeof args.data === 'object' &&
            args.data !== null &&
            'routeContractVersion' in args.data
        return parse([v5 ? editable : durable])
    })
    const {plan} = await std3300KindChangeRepository.preview(12, 8, 91, 'Scalar', 'WavePeak')
    await expect(std3300KindChangeRepository.apply(plan)).resolves.toMatchObject({
        matches: true,
        route: {raw: {deviceExtension: {kind: 'STD3300', config}}},
    })
    expect(
        request.mock.calls
            .filter(([args]) => args.method === apiMethods.getMeasureRoutes)
            .map(([args]) => args.data),
    ).toEqual([{uid: 12, ids: [8], routeContractVersion: 5}])
})

test('не подтверждает запись, если читаемый маршрут v5 всё ещё содержит прежний тип', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.previewStd3300FunctionKindChange) return parse(response)
        if (args.method === apiMethods.applyStd3300FunctionKindChange) throw new Error('timeout')
        const v5 =
            typeof args.data === 'object' &&
            args.data !== null &&
            'routeContractVersion' in args.data
        const oldPoint = planned.items.map((item) => ({
            ...item,
            measurementConfig: {
                special: {...item.measurementConfig.special, inputKind: 'Signal', mode: 'Ordinary'},
            },
        }))
        return parse([{...planned, routeContractVersion: 5, items: v5 ? oldPoint : planned.items}])
    })
    const {plan} = await std3300KindChangeRepository.preview(12, 8, 91, 'Scalar', 'WavePeak')
    await expect(std3300KindChangeRepository.apply(plan)).resolves.toMatchObject({
        matches: false,
        route: {items: [{raw: {measurementConfig: {special: {inputKind: 'Signal'}}}}]},
    })
})

test('изменение соседней функции не отменяет подтверждение выбранной функции', async () => {
    const sibling = {...planned.items[0]!, id: 92, sortOrder: 1}
    const serverRoute = {...planned, items: [...planned.items, {...sibling, tagAddr: 'новый'}]}
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.previewStd3300FunctionKindChange)
            return parse({
                ...response,
                plannedMeasureRoute: {...planned, items: [...planned.items, sibling]},
                otherItemCountUnchanged: 1,
            })
        if (args.method === apiMethods.applyStd3300FunctionKindChange)
            return parse({...ack, originalItemCount: 2})
        return parse([{...serverRoute, routeContractVersion: 5}])
    })
    const {plan} = await std3300KindChangeRepository.preview(12, 8, 91, 'Scalar', 'WavePeak')
    await expect(std3300KindChangeRepository.apply(plan)).resolves.toMatchObject({
        matches: true,
        route: {items: [{id: 91}, {id: 92, tagAddr: 'новый'}]},
    })
})

test('останавливает первую запись, если сессия сменилась до отправки запроса', async () => {
    let isCurrent = true
    const write = vi.fn<() => void>()
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (args, parse, options) => {
            if (args.method === apiMethods.previewStd3300FunctionKindChange) return parse(response)
            if (args.method === apiMethods.applyStd3300FunctionKindChange) {
                await Promise.resolve()
                isCurrent = false
                if (options?.isCurrent?.() === false) throw new RequestContextChangedError()
                write()
                return parse(ack)
            }
            return parse([{...planned, routeContractVersion: 5}])
        })
    const {plan} = await std3300KindChangeRepository.preview(12, 8, 91, 'Scalar', 'WavePeak')
    await expect(std3300KindChangeRepository.apply(plan, () => isCurrent)).rejects.toThrow(
        RequestContextChangedError,
    )
    expect(write).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledTimes(2)
})

test('отклоняет план, если параметры выбранной функции относятся к другому режиму', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_args, parse) => parse({...response, toMode: 'WaveRms'}))
    await expect(
        std3300KindChangeRepository.preview(12, 8, 91, 'Scalar', 'WaveRms'),
    ).rejects.toThrow('Предпросмотр относится к другой функции.')
    expect(request).toHaveBeenCalledTimes(1)
})
