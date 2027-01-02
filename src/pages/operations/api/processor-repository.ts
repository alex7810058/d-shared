import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'

import type {ProcessorRecord} from '../model/processor'

const parameterValueTypeSchema = z.enum([
    'number',
    'integer',
    'string',
    'boolean',
    'enum',
    'datetime',
])
const dspTypeSchema = z.enum(['Common', 'Ordinary', 'Phase', 'Rounded', 'Scalar', 'Full'])

const legacyNumericInputSchema = z
    .object({
        max: z.number(),
        min: z.number(),
        increment: z.number(),
        decimalPlaces: z.number().int().nonnegative(),
    })
    .loose()

const parameterConditionSchema = z
    .object({
        key: z.string(),
        equals: z.unknown().optional(),
        notEquals: z.unknown().optional(),
        in: z.array(z.unknown()).optional(),
    })
    .loose()

const parameterEnumOptionSchema = z
    .object({
        value: z.string(),
        label: z.string().optional(),
        legacyCode: z.number().int().optional(),
        reasonCode: z.string().optional(),
    })
    .loose()

const processorParameterSchema = z
    .object({
        key: z.string(),
        type: parameterValueTypeSchema,
        label: z.string(),
        default: z.unknown(),
        required: z.boolean(),
        persisted: z.boolean(),
        legacyNumericInput: legacyNumericInputSchema.optional(),
        unit: z.string().optional(),
        suggestedValues: z.array(z.number()).optional(),
        trueLabel: z.string().optional(),
        falseLabel: z.string().optional(),
        options: z.array(parameterEnumOptionSchema).optional(),
        unsupportedOptions: z.array(parameterEnumOptionSchema).optional(),
        visibleWhen: parameterConditionSchema.optional(),
        enabledWhen: parameterConditionSchema.optional(),
        requiresExplicitChoice: z.boolean().optional(),
    })
    .loose()

const sourceFileSchema = z
    .object({
        path: z.string(),
        sha256: z.string(),
    })
    .loose()

const processorSchema = z
    .object({
        processorId: z.string(),
        name: z.string(),
        type: dspTypeSchema,
        notes: z.string(),
        typeCode: z.number().int(),
        formRules: z.array(z.unknown()),
        imageIndex: z.number().int(),
        parameters: z.array(processorParameterSchema),
        sourceFiles: z.array(sourceFileSchema),
        formDefaults: z.record(z.string(), z.unknown()),
        legacyModule: z.string(),
        formOnlyFields: z.array(z.string()),
        legacyDefaults: z.record(z.string(), z.unknown()),
        executionStatus: z.string(),
        hasParametersDlg: z.boolean(),
        executionSupported: z.boolean(),
        configurationSupported: z.boolean(),
    })
    .loose()

const getDspProcessorsResponseSchema = z
    .object({
        catalogSource: z.string(),
        contractVersion: z.number().int(),
        count: z.number().int().nonnegative(),
        databaseWritePerformed: z.boolean(),
        processors: z.array(processorSchema),
    })
    .loose()

export type GetDspProcessorsResponse = {
    catalogSource: string
    contractVersion: number
    count: number
    databaseWritePerformed: boolean
    processors: ProcessorRecord[]
}

function parseGetDspProcessorsResponse(raw: unknown): GetDspProcessorsResponse {
    return getDspProcessorsResponseSchema.parse(raw)
}

export function getDspProcessors(): Promise<GetDspProcessorsResponse> {
    return diezApi.request<GetDspProcessorsResponse>(
        {
            iface: apiIfaces.diaes,
            method: 'getDspProcessors',
            data: {},
        },
        parseGetDspProcessorsResponse,
    )
}
