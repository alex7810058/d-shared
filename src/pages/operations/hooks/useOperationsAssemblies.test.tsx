import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {queryKeys} from '@/shared/api'

import {assemblyRepository} from '../api/assembly-repository'
import type {AssemblyRecord} from '../model/assembly'
import {useOperationsAssemblies} from './useOperationsAssemblies'

function assembly(id: number): AssemblyRecord {
    return {
        id,
        name: String(id),
        imageIndex: 0,
        revision: 1,
        typeCode: 0,
        type: 'Common',
        legacySource: {path: '', sha256: ''},
        configurationSupported: true,
        configurationBlockers: [],
        executionSupported: true,
        steps: [{processorId: 'Test', parameters: {x: 1}}],
    }
}

function editor() {
    const client = new QueryClient({defaultOptions: {queries: {retry: false, staleTime: Infinity}}})
    client.setQueryData(queryKeys.operations.assemblies, [assembly(1), assembly(2)])
    const {result} = renderHook(useOperationsAssemblies, {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    act(() => result.current.setSelectedId(1))
    act(() => result.current.updateStep(0, {x: 2}))
    return result
}

afterEach(() => {
    vi.restoreAllMocks()
})

test('на время записи и обновления ревизии блокируются только правки сохраняемой сборки', async () => {
    let save!: () => void
    let refresh!: () => void
    const saved = new Promise<void>((resolve) => {
        save = resolve
    })
    const refreshed = new Promise<void>((resolve) => {
        refresh = resolve
    })
    const updated = {
        ...assembly(1),
        revision: 2,
        steps: [{processorId: 'Test', parameters: {x: 2}}],
    }
    const update = vi
        .spyOn(assemblyRepository, 'updateDspAssembly')
        .mockImplementation(async () => {
            await saved
            return updated
        })
    const load = vi.spyOn(assemblyRepository, 'getDspAssemblies').mockImplementation(async () => {
        await refreshed
        return {
            count: 2,
            assemblies: [updated, assembly(2)],
            catalogSource: '',
            contractVersion: 1,
            databaseWritePerformed: false,
        }
    })
    const result = editor()
    act(() => result.current.saveSteps())
    await waitFor(() => expect(result.current.savingSteps).toBe(true))
    act(() => result.current.updateStep(0, {x: 3}))
    expect(result.current.draftSteps[0]?.parameters.x).toBe(2)
    act(() => result.current.saveSteps())
    act(() => result.current.revertSteps())
    expect(result.current.stepsDirty).toBe(true)
    act(() => result.current.setSelectedId(2))
    expect(result.current.savingSteps).toBe(false)
    act(() => result.current.updateStep(0, {x: 4}))
    act(() => result.current.setSelectedId(1))
    save()
    await waitFor(() => expect(load).toHaveBeenCalled())
    expect(result.current.savingSteps).toBe(true)
    act(() => result.current.removeStep(0))
    expect(result.current.draftSteps).toEqual(updated.steps)
    refresh()
    await waitFor(() => expect(result.current.savingSteps).toBe(false))
    expect(update).toHaveBeenCalledTimes(1)
    expect(result.current.selectedAssembly?.revision).toBe(2)
    expect(result.current.stepsDirty).toBe(false)
    act(() => result.current.setSelectedId(2))
    expect(result.current.draftSteps[0]?.parameters.x).toBe(4)
    expect(result.current.stepsDirty).toBe(true)
})

test('ошибка сохранения оставляет черновик доступным для правки', async () => {
    const update = vi
        .spyOn(assemblyRepository, 'updateDspAssembly')
        .mockRejectedValue(new Error('Ошибка записи'))
    const result = editor()
    act(() => result.current.saveSteps())
    await waitFor(() => expect(update).toHaveBeenCalled())
    await waitFor(() => expect(result.current.savingSteps).toBe(false))
    expect(result.current.draftSteps[0]?.parameters.x).toBe(2)
    act(() => result.current.updateStep(0, {x: 3}))
    expect(result.current.draftSteps[0]?.parameters.x).toBe(3)
})
