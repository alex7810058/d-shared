import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {
    std3300NativeEditor,
    Std3300NativeUncertainError,
    type Std3300NativeRoute,
} from '../std3300-native-editor'
import {nativeTopologyRepository, planNativeTopology} from '../std3300-native-topology'

const add = {
    operation: 'Add',
    mode: 'WaveRms',
    units: 'Speed',
    filterFrequency: 2,
    upperFrequency: 1000,
} as const

function base(channels = 1): Std3300NativeRoute {
    return {
        uid: 12,
        id: 8,
        routeTypeId: 17,
        name: 'Маршрут',
        targetDeviceTypeCode: 18,
        routeContractVersion: 12,
        deviceSnapshot: {deviceType: 'STD3300'},
        std3300Editor: {usedChannels: channels},
        items: [
            {
                id: 91,
                tagAddr: 'Точка',
                deviceId: 7,
                devicePath: '0/1',
                enabled: true,
                sortOrder: 0,
                measurementConfig: {
                    deviceType: 'STD3300',
                    inputKind: 'Signal',
                    std3300Parameters: Array.from({length: 32}, (_, slot) => ({
                        slot,
                        typeId: 0,
                        channelMask: 1,
                        dimension: 0,
                        flags: 0,
                        paramsRaw: [0, 0, 0, 0],
                        levelsRaw: [0, 0],
                    })),
                },
                std3300ParameterBlockSha256: 'A'.repeat(64),
                std3300SourceSemanticEmpty: true,
                std3300SemanticScalarTopologyAddSupported: true,
                std3300SemanticScalarTopologyRemoveSupported: false,
            },
        ],
    }
}
afterEach(() => vi.restoreAllMocks())

test.each([1, 2])(
    'создаёт штатный блок скаляра для %i каналов и сохраняет точку при удалении последнего',
    (channels) => {
        const original = base(channels)
        const plan = planNativeTopology(original, 91, add)
        const records = plan.expected.items[0]!.measurementConfig.std3300Parameters as {
            typeId: number
            channelMask: number
            paramsRaw: number[]
        }[]
        expect(records.slice(0, channels)).toEqual(
            Array.from({length: channels}, (_, index) =>
                expect.objectContaining({
                    slot: index,
                    typeId: 1,
                    channelMask: index + 1,
                    dimension: 102,
                    paramsRaw: [1073741824, 1148846080, 0, 0],
                    levelsRaw: [0, 0],
                }),
            ),
        )
        expect(records.slice(channels).every(({typeId}) => typeId === 0)).toBe(true)
        expect(original.items[0]!.measurementConfig.std3300Parameters).not.toEqual(records)
        const filled: Std3300NativeRoute = {
            ...original,
            items: [
                {
                    ...original.items[0]!,
                    measurementConfig: plan.expected.items[0]!.measurementConfig,
                    std3300SourceSemanticEmpty: false,
                    std3300SemanticScalarTopologyRemoveSupported: true,
                    std3300SemanticScalarRecognitionStatus: 'FullyRecognizedEditable',
                    std3300SemanticScalars: [
                        {
                            ordinal: 0,
                            nativeStartSlot: 0,
                            nativeSlotCount: channels as 1 | 2,
                            mode: 'WaveRms',
                            modeEditable: false,
                            units: 'Speed',
                            unitsEditable: true,
                            filterFrequency: 2,
                            filterFrequencyEditable: true,
                            upperFrequency: 1000,
                            upperFrequencyEditable: true,
                        },
                    ],
                },
            ],
        }
        const cleared = planNativeTopology(filled, 91, {operation: 'Remove', ordinal: 0})
        expect(cleared.expected.items).toHaveLength(1)
        expect(cleared.expected.items[0]!.measurementConfig).toEqual(
            original.items[0]!.measurementConfig,
        )
    },
)

test('не разрешает V12 для маршрута без снимка и конфигурации в оболочке', () => {
    expect(() => planNativeTopology({...base(), deviceSnapshot: null}, 91, add)).toThrow(
        'Не удалось подтвердить',
    )
    const wrapped = base()
    wrapped.items[0]!.measurementConfig = {rms: wrapped.items[0]!.measurementConfig}
    expect(() => planNativeTopology(wrapped, 91, add)).toThrow(
        'изменение состава параметров маршрута недоступно',
    )
})

test('проверяет весь маршрут после V12 и при потерянном ответе повторяет только чтение', async () => {
    const plan = planNativeTopology(base(), 91, add)
    const saved: Std3300NativeRoute = {
        ...plan.base,
        items: [
            {
                ...plan.base.items[0]!,
                measurementConfig: plan.expected.items[0]!.measurementConfig,
                std3300ParameterBlockSha256: 'B'.repeat(64),
            },
        ],
    }
    const request = vi.spyOn(diezApi, 'request').mockRejectedValueOnce(new Error('TIMEOUT'))
    vi.spyOn(std3300NativeEditor, 'read')
        .mockResolvedValueOnce({...saved, name: 'Другой маршрут'})
        .mockResolvedValueOnce(saved)
    await expect(nativeTopologyRepository.apply(plan)).rejects.toBeInstanceOf(
        Std3300NativeUncertainError,
    )
    await expect(nativeTopologyRepository.verify(plan)).resolves.toEqual(saved)
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0]![0]).toMatchObject({
        method: apiMethods.putMeasureRoute,
        data: {
            routeContractVersion: 12,
            std3300SemanticScalarTopologyChanges: [
                {routeItemId: 91, expectedParameterBlockSha256: 'A'.repeat(64), ...add},
            ],
        },
    })
})
