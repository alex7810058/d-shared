import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'

const processorScopeSchema = z
    .object({
        oddEnvelopeSupported: z.boolean().optional(),
        oddCalcSignalSupported: z.boolean().optional(),
        butterworthBandStopSupported: z.boolean().optional(),
        bandStopImplementation: z.string().optional(),
        legacyUnstableDirectFormReproduced: z.boolean().optional(),
        besselSupported: z.boolean().optional(),
    })
    .loose()
    .optional()

const cacheLifecycleSchema = z
    .object({
        revision: z.string(),
        automatic: z.boolean(),
        scope: z.string(),
        releaseRequired: z.boolean(),
    })
    .loose()
    .optional()

const inlineRunSchema = z
    .object({
        revision: z.string(),
        maxReplyBytes: z.number().optional(),
        processorScope: processorScopeSchema,
    })
    .loose()
    .optional()

const visualizationBranchSchema = z
    .object({
        revision: z.string().optional(),
    })
    .loose()
    .optional()

const visualizationSchema = z
    .object({
        contractVersion: z.number().optional(),
        kinds: z.array(z.string()).optional(),
        spectrum: visualizationBranchSchema,
        fullSpectrum: visualizationBranchSchema,
    })
    .loose()
    .optional()

const assemblyDisplaySchema = z
    .object({
        revision: z.string().optional(),
        kinds: z.array(z.string()).optional(),
    })
    .loose()
    .optional()

const saveSchema = z.record(z.string(), z.unknown()).optional()

const collectionSaveSchema = z.record(z.string(), z.unknown()).optional()

const fullSeriesSchema = z
    .object({
        revision: z.string(),
        maxReplyBytes: z.number().optional(),
    })
    .loose()
    .optional()

const savedFullSpectrumViewSchema = z.record(z.string(), z.unknown()).optional()

const dspExecutionSchema = z
    .object({
        inlineRun: inlineRunSchema,
        cacheLifecycle: cacheLifecycleSchema,
        visualization: visualizationSchema,
        assemblyDisplay: assemblyDisplaySchema,
        assemblyDisplayExtended: assemblyDisplaySchema,
        save: saveSchema,
        collectionSave: collectionSaveSchema,
        savedFullSpectrumView: savedFullSpectrumViewSchema,
    })
    .loose()
    .optional()

const acousticsSchema = z
    .object({
        fullSeries: fullSeriesSchema,
    })
    .loose()
    .optional()

const getCapabilitiesResponseSchema = z
    .object({
        // methods — карта «название метода → true», не массив
        methods: z.record(z.string(), z.unknown()).optional(),
        dspExecution: dspExecutionSchema,
        acoustics: acousticsSchema,
    })
    .loose()

export type ProcessorScope = z.infer<typeof processorScopeSchema>
export type CacheLifecycle = z.infer<typeof cacheLifecycleSchema>
export type InlineRunCapabilities = z.infer<typeof inlineRunSchema>
export type VisualizationCapabilities = z.infer<typeof visualizationSchema>
export type GetCapabilitiesResponse = z.infer<typeof getCapabilitiesResponseSchema>

/**
 * Получает capabilities сессии один раз при входе в раздел.
 * Zod-схема мягкая (loose), чтобы не падать на новых полях сервера.
 */
export function getCapabilities(): Promise<GetCapabilitiesResponse> {
    return diezApi.request<GetCapabilitiesResponse>(
        {
            iface: apiIfaces.diaes,
            method: 'getCapabilities',
            data: {},
        },
        (raw) => getCapabilitiesResponseSchema.parse(raw),
    )
}
