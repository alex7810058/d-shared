import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {ActiveAnalyzer} from '../model/context'
import {
    getRegisteredAnalyzers,
    identifyAnalyzerFamily,
    type RegisteredAnalyzer,
} from './analyzer-registry'

const text = z.string().trim().min(1)
const catalog = z
    .array(
        z.object({
            deviceTypeCode: z.int().positive(),
            deviceType: text,
            displayName: text,
            runtimeModelId: z.int().nonnegative().nullable(),
        }),
    )
    .refine(
        (rows) =>
            new Set(rows.map((r) => r.deviceTypeCode)).size === rows.length &&
            new Set(rows.map((r) => r.deviceType)).size === rows.length,
        {error: 'Типы приборов повторяются'},
    )

/** Читает каталог типов R3.7 без вымышленных физических идентификаторов. */
export async function getApplicationAnalyzers(): Promise<RegisteredAnalyzer[]> {
    const rows = await diezApi.request(
        {iface: apiIfaces.hub, method: apiMethods.getDevices, data: {scope: 'types'}},
        (data) => parseSchema(catalog, data),
    )
    return rows.map((row) => ({
        id: `type:${row.deviceTypeCode}`,
        deviceTypeCode: row.deviceTypeCode,
        name: row.displayName,
        model: row.displayName,
        deviceType: row.deviceType,
        ...(row.runtimeModelId === null ? {} : {modelId: row.runtimeModelId}),
        family: identifyAnalyzerFamily(row.deviceType),
        deviceKey: null,
        transport: null,
    }))
}
/** Возвращает источник выбранного типа либо ранее выбранного физического прибора. */
export function getAnalyzerSelectionRegistry(analyzer: ActiveAnalyzer | null) {
    return analyzer?.deviceTypeCode === undefined
        ? getRegisteredAnalyzers()
        : getApplicationAnalyzers()
}
/** Разделяет кэш каталога типов и физического реестра. */
export function analyzerSelectionQueryKey(analyzer: ActiveAnalyzer | null) {
    return analyzer?.deviceTypeCode === undefined
        ? queryKeys.analyzerRegistry
        : queryKeys.applicationAnalyzers
}
