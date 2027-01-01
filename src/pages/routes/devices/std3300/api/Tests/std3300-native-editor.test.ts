import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {
    planStd3300NativeEdit,
    Std3300NativeUncertainError,
    std3300NativeEditor,
} from '../std3300-native-editor'

const header = {
    uid: 12,
    id: 8,
    routeTypeId: 19,
    name: 'СКЗ',
    targetDeviceTypeCode: 18,
    deviceSnapshot: {deviceType: 'STD3300', extraSnapshotData: [1, 2, 3]},
    std3300Editor: {usedChannels: 1},
}
const slots = Array.from({length: 32}, (_, slot) => ({
    slot,
    typeId: slot === 0 ? 1 : 0,
    channelMask: 1,
    dimension: slot === 0 ? 101 : 0,
    flags: 0,
    paramsRaw: slot === 0 ? [1101004800, 1148846080, 0, 0] : [0, 0, 0, 0],
    levelsRaw: [0, 0],
}))
const anchor = {
    id: 80,
    tagAddr: 'Точка №1',
    deviceId: 57,
    devicePath: '0/3',
    enabled: true,
    sortOrder: 0,
    measurementConfig: {
        rms: {inputKind: 'Signal', deviceType: 'STD3300', std3300Parameters: slots},
    },
}
const sibling = {
    ...anchor,
    id: 81,
    sortOrder: 1,
    measurementConfig: {rms: {inputKind: 'Scalar', deviceType: 'STD3300', std3300Parameters: []}},
}
const projection = {
    ordinal: 0,
    nativeStartSlot: 0,
    nativeSlotCount: 1,
    mode: 'WaveRms',
    modeEditable: false,
    units: 'Acceleration',
    unitsEditable: true,
    filterFrequency: 20,
    filterFrequencyEditable: true,
    upperFrequency: 1000,
    upperFrequencyEditable: true,
}
function nativeRoute(saved = false) {
    const raw = structuredClone({
        ...header,
        routeContractVersion: 11,
        items: [
            {
                ...anchor,
                std3300ParameterBlockSha256: (saved ? 'B' : 'A').repeat(64),
                std3300SemanticScalarRecognitionStatus: 'FullyRecognizedEditable',
                std3300SemanticScalarEditingSupported: true,
                std3300SemanticScalars: [projection],
            },
            sibling,
        ],
    })
    if (saved) {
        raw.items[0]!.measurementConfig.rms.std3300Parameters[0]!.dimension = 102
        Object.assign(raw.items[0]!, {std3300SemanticScalars: [{...projection, units: 'Speed'}]})
    }
    return raw
}

afterEach(() => vi.restoreAllMocks())

test('отправляет исходный V11 и подтверждает одну правку скаляра повторным чтением', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([nativeRoute()]))
    const base = await std3300NativeEditor.read(header)
    const plan = planStd3300NativeEdit(base, 80, {ordinal: 0, units: 'Speed'})
    request.mockImplementationOnce(async (_request, parse) =>
        parse({
            routeContractVersion: 11,
            measureRoutesSaved: 1,
            measureRouteItemsSaved: 2,
            measureRouteItemsDeleted: 0,
        }),
    )
    request.mockImplementationOnce(async (_request, parse) => parse([nativeRoute(true)]))

    await expect(std3300NativeEditor.apply(plan)).resolves.toMatchObject(nativeRoute(true))
    expect(request.mock.calls.map(([data]) => data)).toEqual([
        {
            iface: apiIfaces.hub,
            method: apiMethods.getMeasureRoutes,
            data: {uid: 12, ids: [8], routeContractVersion: 11},
        },
        {
            iface: apiIfaces.hub,
            method: apiMethods.putMeasureRoute,
            data: {
                uid: 12,
                routeContractVersion: 11,
                measureRoute: {
                    uid: header.uid,
                    id: header.id,
                    routeTypeId: header.routeTypeId,
                    name: header.name,
                    deviceSnapshot: header.deviceSnapshot,
                    std3300Editor: header.std3300Editor,
                    items: [anchor, sibling],
                },
                std3300SemanticScalarEdits: [
                    {
                        routeItemId: 80,
                        expectedParameterBlockSha256: 'A'.repeat(64),
                        changes: [{ordinal: 0, units: 'Speed'}],
                    },
                ],
            },
        },
        {
            iface: apiIfaces.hub,
            method: apiMethods.getMeasureRoutes,
            data: {uid: 12, ids: [8], routeContractVersion: 11},
        },
    ])
})

test('не подтверждает запись при изменении соседнего нативного слота', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([nativeRoute()]))
    const plan = planStd3300NativeEdit(await std3300NativeEditor.read(header), 80, {
        ordinal: 0,
        units: 'Speed',
    })
    request.mockRejectedValueOnce(new Error('TIMEOUT'))
    request.mockImplementationOnce(async (_request, parse) => {
        const changed = nativeRoute(true)
        changed.items[0]!.measurementConfig.rms.std3300Parameters[1]!.flags = 1
        return parse([changed])
    })
    await expect(std3300NativeEditor.apply(plan)).rejects.toBeInstanceOf(
        Std3300NativeUncertainError,
    )

    request.mockImplementationOnce(async (_request, parse) => parse([nativeRoute(true)]))
    await expect(std3300NativeEditor.verify(plan)).resolves.toMatchObject(nativeRoute(true))
    expect(
        request.mock.calls.filter(([call]) => call.method === apiMethods.putMeasureRoute),
    ).toHaveLength(1)
})

test('при устаревшем SHA просит заново загрузить параметры и не повторяет запись', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse([nativeRoute()]))
    const plan = planStd3300NativeEdit(await std3300NativeEditor.read(header), 80, {
        ordinal: 0,
        units: 'Speed',
    })
    request.mockRejectedValueOnce(new ApiResponseError('stale SParam[32] base'))
    await expect(std3300NativeEditor.apply(plan)).rejects.toThrow('Загрузите параметры заново')
    expect(request).toHaveBeenCalledTimes(2)
})
