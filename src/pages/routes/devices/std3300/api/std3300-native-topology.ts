import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {routeObjectSchema} from '../../../api/schemas'
import {fingerprint} from '../../../utils/utils'
import {
    std3300NativeDurableRouteSchema,
    std3300NativeEditor,
    std3300NativeFilters,
    std3300NativeUpperFrequencies,
    std3300NativeSlotsSchema,
    Std3300NativeStaleError,
    Std3300NativeUncertainError,
    type Std3300NativeRoute,
} from './std3300-native-editor'

export const nativeAddModes = [
    'WaveRms',
    'WavePeak',
    'WavePeakToPeak',
    'AbsoluteRms',
    'AbsolutePeak',
    'AbsolutePeakToPeak',
] as const
export type NativeTopologyCommand =
    | {
          operation: 'Add'
          mode: (typeof nativeAddModes)[number]
          units: 'Acceleration' | 'Speed' | 'Micrometers'
          filterFrequency: number
          upperFrequency: number
      }
    | {operation: 'Remove'; ordinal: number}
type NativeRecord = {
    slot: number
    typeId: number
    channelMask: number
    dimension: number
    flags: number
    paramsRaw: number[]
    levelsRaw: number[]
}
export interface NativeTopologyPlan {
    base: Std3300NativeRoute
    itemId: number
    sha: string
    command: NativeTopologyCommand
    expected: ReturnType<typeof std3300NativeDurableRouteSchema.parse>
}
const typeIds = {
    WaveRms: 1,
    WavePeak: 2,
    WavePeakToPeak: 3,
    AbsoluteRms: 8,
    AbsolutePeak: 9,
    AbsolutePeakToPeak: 10,
}
const sortOrder: Record<number, number> = {
    15: 23,
    14: 24,
    6: 25,
    5: 26,
    9: 28,
    10: 29,
    8: 36,
    7: 38,
    1: 39,
    2: 40,
    3: 41,
}
const dimensions = {Acceleration: 101, Speed: 102, Micrometers: 103}
function floatBits(value: number) {
    const view = new DataView(new ArrayBuffer(4))
    view.setFloat32(0, value, true)
    return view.getUint32(0, true)
}
function upperValue(record: NativeRecord) {
    const view = new DataView(new ArrayBuffer(4))
    view.setUint32(0, record.paramsRaw[1]!, true)
    return view.getFloat32(0, true)
}

/** Готовит штатный набор 32 нативных записей для одной операции V12. */
export function planNativeTopology(
    base: Std3300NativeRoute,
    itemId: number,
    command: NativeTopologyCommand,
): NativeTopologyPlan {
    const point = base.items.find(({id}) => id === itemId)
    const channels = base.std3300Editor?.usedChannels
    if (
        !base.deviceSnapshot ||
        base.deviceSnapshot.deviceType !== 'STD3300' ||
        base.routeContractVersion !== 12 ||
        !point?.std3300ParameterBlockSha256 ||
        (channels !== 1 && channels !== 2)
    )
        throw new Error('Не удалось подтвердить изменение состава нативных параметров этой точки.')
    const config = point.measurementConfig
    if (config.deviceType !== 'STD3300' || config.inputKind !== 'Signal')
        throw new Error('В этом формате изменение состава параметров маршрута недоступно.')
    const permitted =
        command.operation === 'Add'
            ? point.std3300SemanticScalarTopologyAddSupported
            : point.std3300SemanticScalarTopologyRemoveSupported
    if (!permitted) throw new Error('Для выбранной точки эта операция недоступна.')
    const records = parseSchema(
        std3300NativeSlotsSchema,
        config.std3300Parameters,
        'Не удалось получить все настройки точки.',
    )
    const projections = point.std3300SemanticScalars ?? []
    const groups = projections.map((scalar) =>
        records
            .filter(
                (record) =>
                    record.slot >= scalar.nativeStartSlot &&
                    record.slot < scalar.nativeStartSlot + scalar.nativeSlotCount,
            )
            .map((record) => structuredClone(record)),
    )
    if (
        !point.std3300SourceSemanticEmpty &&
        point.std3300SemanticScalarRecognitionStatus !== 'FullyRecognizedEditable'
    )
        throw new Error('Не удалось распознать состав параметров этой точки.')
    if (command.operation === 'Remove') {
        if (!projections.some(({ordinal}) => ordinal === command.ordinal))
            throw new Error('Выбранный параметр больше недоступен.')
        groups.splice(
            projections.findIndex(({ordinal}) => ordinal === command.ordinal),
            1,
        )
    } else {
        if (
            !nativeAddModes.includes(command.mode) ||
            !std3300NativeFilters.some((x) => x === command.filterFrequency) ||
            !std3300NativeUpperFrequencies.some((x) => x === command.upperFrequency) ||
            !(command.units in dimensions)
        )
            throw new Error('Проверьте параметры нового скаляра.')
        if (
            groups.some(
                ([record]) =>
                    record!.typeId === typeIds[command.mode] &&
                    upperValue(record!) === command.upperFrequency,
            )
        )
            throw new Error(
                'Уже есть параметр этого режима с такой верхней частотой. Выберите другую частоту или режим.',
            )
        groups.push(
            Array.from({length: channels}, (_, index) => ({
                slot: 0,
                typeId: typeIds[command.mode],
                channelMask: index + 1,
                dimension: dimensions[command.units],
                flags: 0,
                paramsRaw: [
                    floatBits(command.filterFrequency),
                    floatBits(command.upperFrequency),
                    0,
                    0,
                ],
                levelsRaw: [0, 0],
            })),
        )
        groups.sort(
            ([a], [b]) =>
                sortOrder[a!.typeId]! - sortOrder[b!.typeId]! || upperValue(a!) - upperValue(b!),
        )
    }
    const next = groups.flat().map((record, slot) => ({...record, slot}))
    if (next.length > 32)
        throw new Error('В точке недостаточно свободных мест для нового параметра.')
    while (next.length < 32)
        next.push({
            slot: next.length,
            typeId: 0,
            channelMask: 1,
            dimension: 0,
            flags: 0,
            paramsRaw: [0, 0, 0, 0],
            levelsRaw: [0, 0],
        })
    const expected = std3300NativeDurableRouteSchema.parse(base)
    expected.items.find(({id}) => id === itemId)!.measurementConfig = {
        ...config,
        std3300Parameters: next,
    }
    return {base, itemId, sha: point.std3300ParameterBlockSha256, command, expected}
}

/** Записывает состав скаляров V12 и независимо сверяет полный сохранённый маршрут. */
export const nativeTopologyRepository = {
    capabilities: () =>
        diezApi.request(
            {iface: apiIfaces.hub, method: apiMethods.getStd3300FrontendCapabilities, data: {}},
            (data) => {
                const value = parseSchema(routeObjectSchema, data)
                return (
                    value.frontendApiContractVersion === 2 &&
                    value.topologyEditingSupported === true &&
                    value.semanticScalarAddSupported === true &&
                    value.semanticScalarRemoveSupported === true
                )
            },
        ),
    async verify(plan: NativeTopologyPlan) {
        const saved = await std3300NativeEditor.read(plan.base, 12)
        const point = saved.items.find(({id}) => id === plan.itemId)
        if (
            !point?.std3300ParameterBlockSha256 ||
            point.std3300ParameterBlockSha256 === plan.sha ||
            fingerprint(std3300NativeDurableRouteSchema.parse(saved)) !== fingerprint(plan.expected)
        )
            throw new Std3300NativeUncertainError()
        return saved
    },
    async apply(plan: NativeTopologyPlan, current = () => true) {
        if (!current()) throw new Error('Рабочая сессия завершилась.')
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.putMeasureRoute,
                    data: {
                        uid: plan.base.uid,
                        routeContractVersion: 12,
                        measureRoute: std3300NativeDurableRouteSchema
                            .omit({targetDeviceTypeCode: true})
                            .parse(plan.base),
                        std3300SemanticScalarTopologyChanges: [
                            {
                                routeItemId: plan.itemId,
                                expectedParameterBlockSha256: plan.sha,
                                ...plan.command,
                            },
                        ],
                    },
                },
                (data) => parseSchema(routeObjectSchema, data),
            )
        } catch (error) {
            if (error instanceof ApiResponseError) {
                if (
                    /stale|differs from current|topology\/binding|std3300Editor changed/i.test(
                        error.message,
                    )
                )
                    throw new Std3300NativeStaleError(
                        'Сохранённая версия маршрута изменилась. Загрузите параметры заново.',
                        {cause: error},
                    )
                throw new Error('Не удалось изменить состав параметров СТД-3300.', {
                    cause: error,
                })
            }
        }
        try {
            return await nativeTopologyRepository.verify(plan)
        } catch (error) {
            throw new Std3300NativeUncertainError(error)
        }
    },
}
