import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'

import type {AssemblyRecord, AssemblyStep} from '../model/assembly'

const dspTypeSchema = z.enum(['Common', 'Ordinary', 'Phase', 'Rounded', 'Scalar', 'Full'])

const assemblyStepSchema = z
    .object({
        processorId: z.string(),
        parameters: z.record(z.string(), z.unknown()),
    })
    .loose()

const legacySourceSchema = z
    .object({
        path: z.string(),
        sha256: z.string(),
    })
    .loose()

const configurationBlockerSchema = z
    .object({
        stepIndex: z.number().int(),
        processorId: z.string(),
        key: z.string(),
        value: z.unknown(),
        reasonCode: z.string(),
    })
    .loose()

const assemblySchema = z
    .object({
        id: z.number().int().positive(),
        name: z.string(),
        imageIndex: z.number().int(),
        typeCode: z.number().int(),
        type: dspTypeSchema,
        steps: z.array(assemblyStepSchema),
        revision: z.number().int().nonnegative(),
        legacySource: legacySourceSchema,
        configurationSupported: z.boolean(),
        configurationBlockers: z.array(configurationBlockerSchema),
        executionSupported: z.boolean(),
    })
    .loose()

const assembliesResponseSchema = z
    .object({
        contractVersion: z.number().int(),
        catalogSource: z.string(),
        count: z.number().int().nonnegative(),
        assemblies: z.array(assemblySchema),
        databaseWritePerformed: z.boolean(),
    })
    .loose()

const assemblyActionResponseSchema = z
    .object({
        contractVersion: z.number().int(),
        assembly: assemblySchema,
        databaseWritePerformed: z.boolean(),
    })
    .loose()

const deleteAssemblyResponseSchema = z
    .object({
        contractVersion: z.number().int(),
        id: z.number().int().positive(),
        deleted: z.boolean(),
        databaseWritePerformed: z.boolean(),
    })
    .loose()

export type AssembliesResponse = {
    contractVersion: number
    catalogSource: string
    count: number
    assemblies: AssemblyRecord[]
    databaseWritePerformed: boolean
}

export type AssemblyActionResponse = {
    contractVersion: number
    assembly: AssemblyRecord
    databaseWritePerformed: boolean
}

export type DeleteAssemblyResponse = {
    contractVersion: number
    id: number
    deleted: boolean
    databaseWritePerformed: boolean
}

function parseAssembliesResponse(raw: unknown): AssembliesResponse {
    return assembliesResponseSchema.parse(raw)
}

function parseAssemblyActionResponse(raw: unknown): AssemblyActionResponse {
    return assemblyActionResponseSchema.parse(raw)
}

function parseDeleteAssemblyResponse(raw: unknown): DeleteAssemblyResponse {
    return deleteAssemblyResponseSchema.parse(raw)
}

export const assemblyRepository = {
    getDspAssemblies: () =>
        diezApi.request<AssembliesResponse>(
            {
                iface: apiIfaces.diaes,
                method: 'getDspAssemblies',
                data: {},
            },
            parseAssembliesResponse,
        ),

    createDspAssembly: (data: {name: string; imageIndex: number; steps: AssemblyStep[]}) =>
        diezApi.request<AssemblyRecord>(
            {
                iface: apiIfaces.diaes,
                method: 'createDspAssembly',
                data,
            },
            (raw) => parseAssemblyActionResponse(raw).assembly,
        ),

    updateDspAssembly: (data: {
        id: number
        expectedRevision: number
        name: string
        imageIndex: number
        steps: AssemblyStep[]
    }) =>
        diezApi.request<AssemblyRecord>(
            {
                iface: apiIfaces.diaes,
                method: 'updateDspAssembly',
                data,
            },
            (raw) => parseAssemblyActionResponse(raw).assembly,
        ),

    copyDspAssembly: (data: {id: number; expectedRevision: number; name: string}) =>
        diezApi.request<AssemblyRecord>(
            {
                iface: apiIfaces.diaes,
                method: 'copyDspAssembly',
                data,
            },
            (raw) => parseAssemblyActionResponse(raw).assembly,
        ),

    deleteDspAssembly: (data: {id: number; expectedRevision: number}) =>
        diezApi.request<DeleteAssemblyResponse>(
            {
                iface: apiIfaces.diaes,
                method: 'deleteDspAssembly',
                data,
            },
            parseDeleteAssemblyResponse,
        ),
}
