import {z} from 'zod'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {routeIdSchema, routeItemStateSchema, routeObjectSchema} from '../../../api/schemas'
import {std3300RouteDeviceCode} from '../../../model/creation'
import {fingerprint, unwrap} from '../../../utils/utils'

const version = 11 as const
const dimensions = {Acceleration: 101, Speed: 102, Micrometers: 103} as const
export const std3300NativeFilters = [
    0, 2, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100,
] as const
export const std3300NativeUpperFrequencies = [500, 1000, 2000, 4000, 8000, 16000, 32000] as const

const scalar = z.object({
    ordinal: z.int().nonnegative(),
    nativeStartSlot: z.int().min(0).max(31),
    nativeSlotCount: z.int().min(1).max(2),
    mode: z.enum([
        'WaveRms',
        'WavePeak',
        'WavePeakToPeak',
        'AbsoluteRms',
        'AbsolutePeak',
        'AbsolutePeakToPeak',
        'PeakFactor',
        'Excess',
        'Asymmetry',
        'Frequency',
        'Phase',
    ]),
    modeEditable: z.literal(false),
    units: z.enum([
        'Unknown',
        'Acceleration',
        'Speed',
        'Micrometers',
        'Hertz',
        'Rpm',
        'Percent',
        'Radians',
        'Degrees',
    ]),
    unitsEditable: z.boolean(),
    filterFrequency: z.number(),
    filterFrequencyEditable: z.boolean(),
    upperFrequency: z.number(),
    upperFrequencyEditable: z.boolean(),
})
const durableItem = routeItemStateSchema.extend({
    id: routeIdSchema,
    tagAddr: z.string().nullable(),
    deviceId: routeIdSchema.nullable(),
    devicePath: z.string().nullable(),
    measurementConfig: routeObjectSchema,
})
const item = durableItem.extend({
    std3300ParameterBlockSha256: z
        .string()
        .regex(/^[A-F\d]{64}$/i)
        .optional(),
    std3300SemanticScalarRecognitionStatus: z
        .enum(['FullyRecognizedEditable', 'OpaqueOrUnsupported'])
        .optional(),
    std3300SemanticScalarEditingSupported: z.boolean().optional(),
    std3300SemanticScalars: z.array(scalar).optional(),
})
export const std3300NativeDurableRouteSchema = z.object({
    uid: routeIdSchema,
    id: routeIdSchema,
    routeTypeId: routeIdSchema,
    name: z.string(),
    targetDeviceTypeCode: z.int().nullable(),
    deviceSnapshot: routeObjectSchema.nullable(),
    std3300Editor: routeObjectSchema.optional(),
    items: z.array(durableItem),
})
const durableRoute = std3300NativeDurableRouteSchema
export const std3300NativeReadSchema = durableRoute.extend({
    routeContractVersion: z.union([z.literal(11), z.literal(12)]),
    items: z.array(
        item.extend({
            std3300SourceSemanticEmpty: z.boolean().optional(),
            std3300SemanticScalarTopologyAddSupported: z.boolean().optional(),
            std3300SemanticScalarTopologyRemoveSupported: z.boolean().optional(),
        }),
    ),
})
const route = std3300NativeReadSchema
const preservedSnapshotWrite = durableRoute.omit({targetDeviceTypeCode: true})
const nativeWord = z.int().min(0).max(0xffffffff)
export const std3300NativeSlotsSchema = z
    .array(
        z.object({
            slot: z.int().min(0).max(31),
            typeId: z.int(),
            channelMask: z.int(),
            dimension: z.int(),
            flags: z.int(),
            paramsRaw: z.tuple([nativeWord, nativeWord, nativeWord, nativeWord]),
            levelsRaw: z.tuple([nativeWord, nativeWord]),
        }),
    )
    .length(32)
    .refine((records) => new Set(records.map(({slot}) => slot)).size === 32)
const slots = std3300NativeSlotsSchema

export type Std3300NativeRoute = z.infer<typeof route>
export type Std3300NativeScalar = z.infer<typeof scalar>
export type Std3300NativeChange = {
    ordinal: number
    units?: keyof typeof dimensions
    filterFrequency?: number
    upperFrequency?: number
}
export interface Std3300NativePlan {
    base: Std3300NativeRoute
    itemId: number
    sha: string
    change: Std3300NativeChange
}

/** Обозначает отказ из-за изменившейся серверной версии маршрута. */
export class Std3300NativeStaleError extends Error {}

/** Блокирует повторную запись, пока её результат нельзя подтвердить чтением. */
export class Std3300NativeUncertainError extends Error {
    constructor(cause?: unknown) {
        super(
            'Сохранение параметров не подтверждено. Проверьте результат перед повторной записью.',
            {
                cause,
            },
        )
    }
}

/** Возвращает список однозначно распознанных нативных параметров выбранной функции. */
export function std3300NativeScalars(base: Std3300NativeRoute, itemId: number) {
    const point = base.items.find(({id}) => id === itemId)
    const editorChannels = base.std3300Editor?.usedChannels
    const snapshotDevice = base.deviceSnapshot?.deviceType
    const routeMatches = base.deviceSnapshot
        ? typeof snapshotDevice === 'string' && snapshotDevice.toUpperCase() === 'STD3300'
        : base.targetDeviceTypeCode === std3300RouteDeviceCode
    return routeMatches &&
        (editorChannels === 1 || editorChannels === 2) &&
        point?.std3300SemanticScalarEditingSupported &&
        point.std3300SemanticScalarRecognitionStatus === 'FullyRecognizedEditable' &&
        point.std3300ParameterBlockSha256
        ? (point.std3300SemanticScalars ?? [])
        : []
}

/** Фиксирует исходный блок и одну разрешённую сервером правку его параметров. */
export function planStd3300NativeEdit(
    base: Std3300NativeRoute,
    itemId: number,
    change: Std3300NativeChange,
): Std3300NativePlan {
    const current = std3300NativeScalars(base, itemId).find(
        ({ordinal}) => ordinal === change.ordinal,
    )
    const point = base.items.find(({id}) => id === itemId)
    if (!current || !point?.std3300ParameterBlockSha256)
        throw new Error('Для этой функции редактирование параметров СТД-3300 недоступно.')
    if (
        (change.units !== undefined && (!current.unitsEditable || !(change.units in dimensions))) ||
        (change.filterFrequency !== undefined &&
            (!current.filterFrequencyEditable ||
                !std3300NativeFilters.some((value) => value === change.filterFrequency))) ||
        (change.upperFrequency !== undefined &&
            (!current.upperFrequencyEditable ||
                !std3300NativeUpperFrequencies.some((value) => value === change.upperFrequency))) ||
        ((change.units === undefined || change.units === current.units) &&
            (change.filterFrequency === undefined ||
                change.filterFrequency === current.filterFrequency) &&
            (change.upperFrequency === undefined ||
                change.upperFrequency === current.upperFrequency))
    )
        throw new Error('Проверьте допустимые значения параметров СТД-3300.')
    return {base, itemId, sha: point.std3300ParameterBlockSha256, change}
}

function floatWord(value: number) {
    const buffer = new DataView(new ArrayBuffer(4))
    buffer.setFloat32(0, value, true)
    return buffer.getUint32(0, true)
}

function expectedReadback(plan: Std3300NativePlan) {
    const result = durableRoute.parse(plan.base)
    const target = result.items.find(({id}) => id === plan.itemId)!
    const config = target.measurementConfig
    const wrapped = unwrap(config)
    const body = wrapped?.body ?? config
    const current = std3300NativeScalars(plan.base, plan.itemId).find(
        ({ordinal}) => ordinal === plan.change.ordinal,
    )!
    const records = parseSchema(
        slots,
        body.std3300Parameters,
        'Некорректный нативный блок СТД-3300.',
    )
    records.sort((a, b) => a.slot - b.slot)
    for (const record of records.slice(
        current.nativeStartSlot,
        current.nativeStartSlot + current.nativeSlotCount,
    )) {
        if (plan.change.units !== undefined) record.dimension = dimensions[plan.change.units]
        if (plan.change.filterFrequency !== undefined)
            record.paramsRaw[0] = floatWord(plan.change.filterFrequency)
        if (plan.change.upperFrequency !== undefined)
            record.paramsRaw[1] = floatWord(plan.change.upperFrequency)
    }
    const newBody = {...body, std3300Parameters: records}
    target.measurementConfig = wrapped ? {[wrapped.kind]: newBody} : newBody
    return result
}

/** Читает и записывает нативные параметры V11 без операций обмена с прибором. */
export const std3300NativeEditor = {
    capabilities: () =>
        diezApi.request(
            {iface: apiIfaces.hub, method: apiMethods.getStd3300FrontendCapabilities, data: {}},
            (data) => {
                const capabilities = parseSchema(routeObjectSchema, data)
                return (
                    capabilities.frontendApiContractVersion === 2 &&
                    capabilities.scalarParameterEditingSupported === true
                )
            },
        ),
    read: (context: {uid: number; id: number}, requestedVersion: 11 | 12 = version) =>
        diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.getMeasureRoutes,
                data: {uid: context.uid, ids: [context.id], routeContractVersion: requestedVersion},
            },
            (data) => {
                const [found] = parseSchema(
                    z.tuple([route]),
                    data,
                    'Не удалось загрузить маршрут СТД-3300 для редактирования.',
                )
                if (
                    found.uid !== context.uid ||
                    found.routeContractVersion !== requestedVersion ||
                    found.id !== context.id ||
                    new Set(found.items.map(({id}) => id)).size !== found.items.length
                )
                    throw new Error('Этот маршрут СТД-3300 несовместим с редактором.')
                return found
            },
        ),
    async verify(plan: Std3300NativePlan) {
        const saved = await std3300NativeEditor.read(plan.base)
        const changed = saved.items.find(({id}) => id === plan.itemId)
        const projection = std3300NativeScalars(saved, plan.itemId).find(
            ({ordinal}) => ordinal === plan.change.ordinal,
        )
        if (
            !projection ||
            changed?.std3300ParameterBlockSha256 === plan.sha ||
            (plan.change.units !== undefined && plan.change.units !== projection.units) ||
            (plan.change.filterFrequency !== undefined &&
                plan.change.filterFrequency !== projection.filterFrequency) ||
            (plan.change.upperFrequency !== undefined &&
                plan.change.upperFrequency !== projection.upperFrequency) ||
            fingerprint(durableRoute.parse(saved)) !== fingerprint(expectedReadback(plan))
        )
            throw new Std3300NativeUncertainError()
        return saved
    },
    async apply(plan: Std3300NativePlan) {
        expectedReadback(plan)
        const measureRoute = plan.base.deviceSnapshot
            ? preservedSnapshotWrite.parse(plan.base)
            : durableRoute.parse(plan.base)
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.putMeasureRoute,
                    data: {
                        uid: plan.base.uid,
                        routeContractVersion: version,
                        measureRoute,
                        std3300SemanticScalarEdits: [
                            {
                                routeItemId: plan.itemId,
                                expectedParameterBlockSha256: plan.sha,
                                changes: [plan.change],
                            },
                        ],
                    },
                },
                (data) =>
                    parseSchema(
                        z.object({
                            routeContractVersion: z.literal(version),
                            measureRoutesSaved: z.literal(1),
                            measureRouteItemsSaved: z.literal(plan.base.items.length),
                            measureRouteItemsDeleted: z.literal(0),
                        }),
                        data,
                        'Не удалось подтвердить сохранение параметров СТД-3300.',
                    ),
            )
        } catch (error) {
            if (error instanceof ApiResponseError) {
                if (
                    /stale SParam|differs from current durable base|topology\/binding|std3300Editor changed/i.test(
                        error.message,
                    )
                )
                    throw new Std3300NativeStaleError(
                        'Сохранённая версия маршрута изменилась. Загрузите параметры заново.',
                        {cause: error},
                    )
                throw new Error(
                    'Не удалось изменить параметры СТД-3300. Проверьте параметры выбранной функции.',
                    {cause: error},
                )
            }
        }
        try {
            return await std3300NativeEditor.verify(plan)
        } catch (error) {
            throw new Std3300NativeUncertainError(error)
        }
    },
}
