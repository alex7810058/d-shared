import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

const selectionSchema = z.object({uid: positiveIdSchema, measureRouteId: positiveIdSchema})
const deviceKeySchema = z.string().regex(/^[1-9][0-9]*$/)
const discoverySchema = z.union([
    z.object({
        isSuccess: z.literal(true),
        deviceType: z.literal('STD500'),
        deviceKey: deviceKeySchema,
    }),
    z
        .object({
            IsSuccess: z.literal(true),
            DeviceType: z.literal('STD500'),
            DeviceKey: deviceKeySchema,
        })
        .transform(({DeviceKey}) => ({deviceKey: DeviceKey})),
])
const bindingsSchema = z.array(
    selectionSchema.extend({
        deviceType: z.string(),
        deviceKey: z.string(),
        lastUploadedRouteNumber: z.int().nullable(),
        canonicalSemanticSha256: z.string().nullish(),
    }),
)

/** Находит действующую привязку подключённого СТД-500 и запускает приём с сохранением. */
export async function acquireAttachedStd500Route(includeSignal: boolean) {
    return acquireStd500Route(await findAttachedStd500Route(), includeSignal)
}

/** Проверяет подключение СТД-500 и возвращает серийный номер прибора. */
export async function discoverStd500() {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.portableDeviceDiscoveryRequest,
            data: {deviceType: 'STD500'},
        },
        (data) => {
            const result = discoverySchema.safeParse(data)
            if (!result.success) throw new Error('Не удалось обнаружить подключённый СТД-500.')
            return result.data.deviceKey
        },
        {timeoutMs: config.dataImport.acquisitionTimeoutMs},
    )
}

/** Возвращает маршрут, однозначно связанный с заданием в памяти подключённого СТД-500. */
export async function findAttachedStd500Route() {
    const deviceKey = await discoverStd500()
    const bindings = await diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.getMeasureRouteDeviceBindings,
            data: {deviceType: 'STD500', deviceKey},
        },
        (data) => parseSchema(bindingsSchema, data),
    )
    const active = bindings.filter(
        (binding) =>
            binding.deviceType === 'STD500' &&
            binding.deviceKey === deviceKey &&
            binding.lastUploadedRouteNumber === 0 &&
            /^[a-f0-9]{64}$/i.test(binding.canonicalSemanticSha256 ?? ''),
    )
    const [selection] = active
    if (!selection) throw new Error('У подключённого СТД-500 нет действующей привязки маршрута.')
    if (active.length > 1)
        throw new Error('У подключённого СТД-500 найдено несколько действующих привязок маршрута.')
    return parseSchema(selectionSchema, selection)
}

/** Считывает и передаёт на сохранение измерения выбранного маршрута. */
export async function acquireStd500Route(
    input: z.infer<typeof selectionSchema>,
    includeSignal: boolean,
) {
    const selection = parseSchema(selectionSchema, input)
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.std500ModelAcquireAndPersistRequest,
            // Серверы прежней версии выгружают сигнал по умолчанию.
            data: {...selection, persist: true, ...(includeSignal ? {} : {includeSignal: false})},
        },
        (data, response) => {
            const outcome = z
                .object({isSuccess: z.boolean(), blockReasons: z.array(z.string()).optional()})
                .safeParse(data)
            if (outcome.success && !outcome.data.isSuccess)
                throw new Error(outcome.data.blockReasons?.join('; ') || 'Чтение не подтверждено')
            const report = parseSchema(
                z.object({
                    isSuccess: z.boolean(),
                    deviceType: z.literal('STD500'),
                    persistRequested: z.literal(true),
                    writePerformed: z.boolean(),
                    blockReasons: z.array(z.string()),
                    selection: selectionSchema,
                    deviceReport: z
                        .object({
                            selectedRoute: selectionSchema,
                            points: z.array(z.unknown()).optional(),
                            persistencePerformed: z.boolean().optional(),
                        })
                        .nullable(),
                }),
                data,
            )
            if (!report.isSuccess || report.blockReasons.length || !report.deviceReport)
                throw new Error(report.blockReasons.join('; ') || 'Чтение не подтверждено')
            if (
                report.selection.uid !== selection.uid ||
                report.selection.measureRouteId !== selection.measureRouteId ||
                report.deviceReport.selectedRoute.uid !== selection.uid ||
                report.deviceReport.selectedRoute.measureRouteId !== selection.measureRouteId
            )
                throw new Error('Ответ относится к другому маршруту')
            return {...report, rawResponse: response ?? data}
        },
        {timeoutMs: config.dataImport.operatorTimeoutMs},
    )
}
