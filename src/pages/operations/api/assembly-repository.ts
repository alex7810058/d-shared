import type {AssemblyRecord, AssemblyStep} from '@/pages/operations/model/assembly.ts'
import {apiIfaces, diezApi} from '@/shared/api'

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

function assertRecord(raw: unknown, context: string): Record<string, unknown> {
    if (typeof raw !== 'object' || raw === null) {
        throw new Error(`Некорректный ответ сервера: ${context}`)
    }
    return raw as Record<string, unknown>
}

function assertAssembliesResponse(raw: unknown): AssembliesResponse {
    const response = assertRecord(raw, 'getDspAssemblies')
    if (!Array.isArray(response.assemblies)) {
        throw new Error('Некорректный ответ: отсутствует поле assemblies')
    }
    if (typeof response.count !== 'number') {
        throw new Error('Некорректный ответ: отсутствует поле count')
    }
    return response as unknown as AssembliesResponse
}

function assertAssemblyResponse(raw: unknown, context: string): AssemblyActionResponse {
    const response = assertRecord(raw, context)
    if (typeof response.assembly !== 'object' || response.assembly === null) {
        throw new Error(`Некорректный ответ: отсутствует поле assembly (${context})`)
    }
    return response as unknown as AssemblyActionResponse
}

function assertDeleteResponse(raw: unknown): DeleteAssemblyResponse {
    const response = assertRecord(raw, 'deleteDspAssembly')
    if (typeof response.id !== 'number' || typeof response.deleted !== 'boolean') {
        throw new Error('Некорректный ответ: отсутствуют id/deleted')
    }
    return response as unknown as DeleteAssemblyResponse
}

export const assemblyRepository = {
    getDspAssemblies: () =>
        diezApi.request<AssembliesResponse>(
            {
                iface: apiIfaces.diaes,
                method: 'getDspAssemblies',
                data: {},
            },
            assertAssembliesResponse,
        ),

    createDspAssembly: (data: {name: string; imageIndex: number; steps: AssemblyStep[]}) =>
        diezApi.request<AssemblyRecord>(
            {
                iface: apiIfaces.diaes,
                method: 'createDspAssembly',
                data,
            },
            (raw) => assertAssemblyResponse(raw, 'createDspAssembly').assembly,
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
            (raw) => assertAssemblyResponse(raw, 'updateDspAssembly').assembly,
        ),

    copyDspAssembly: (data: {id: number; expectedRevision: number; name: string}) =>
        diezApi.request<AssemblyRecord>(
            {
                iface: apiIfaces.diaes,
                method: 'copyDspAssembly',
                data,
            },
            (raw) => assertAssemblyResponse(raw, 'copyDspAssembly').assembly,
        ),

    deleteDspAssembly: (data: {id: number; expectedRevision: number}) =>
        diezApi.request<DeleteAssemblyResponse>(
            {
                iface: apiIfaces.diaes,
                method: 'deleteDspAssembly',
                data,
            },
            assertDeleteResponse,
        ),
}
