import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

import {assemblyRepository} from '@/pages/operations/api/assembly-repository.ts'
import type {AssemblyStep} from '@/pages/operations/model/assembly.ts'
import type {ProcessorRecord} from '@/pages/operations/model/processor.ts'
import {buildDefaultParameters, cloneParameters} from '@/pages/operations/utils/step-parameters.ts'
import {queryKeys} from '@/shared/api'

import {useAssemblies} from './useAssemblies.ts'

function cloneSteps(steps: AssemblyStep[]): AssemblyStep[] {
    return steps.map((step) => ({
        processorId: step.processorId,
        parameters: cloneParameters(step.parameters),
    }))
}

function stepsFingerprint(steps: AssemblyStep[]): string {
    return JSON.stringify(steps)
}

interface DraftEntry {
    revision: number
    steps: AssemblyStep[]
}

/** Управляет черновиком шагов выбранной сборки и сохраняет его через updateDspAssembly. */
export function useOperationsAssemblies() {
    const client = useQueryClient()
    const [contextActiveId, setContextActiveId] = useState<number | null>(null)
    const [selectedId, setSelectedId] = useState<number | null>(null)
    const [dialogAssemblyOpen, setDialogAssemblyOpen] = useState(false)
    const [dialogMode, setDialogMode] = useState<'create' | 'edit' | 'copy'>('create')

    // Черновики шагов, по одному на сборку. Ревизия фиксируется в момент создания черновика:
    // если на сервере ревизия изменилась, черновик считается устаревшим и сбрасывается.
    const [drafts, setDrafts] = useState<Record<number, DraftEntry>>({})

    const assembliesQuery = useAssemblies()
    const assembliesList = assembliesQuery.data ?? []
    const selectedAssembly = assembliesList.find((a) => a.id === selectedId) ?? null

    const sourceSteps = selectedAssembly?.steps ?? []
    const currentDraft = selectedId !== null ? drafts[selectedId] : undefined
    const draftSteps =
        currentDraft && selectedAssembly && currentDraft.revision === selectedAssembly.revision
            ? currentDraft.steps
            : cloneSteps(sourceSteps)

    const dirty = stepsFingerprint(draftSteps) !== stepsFingerprint(sourceSteps)

    // Убираем устаревшие черновики при обновлении списка с сервера
    useEffect(() => {
        if (assembliesList.length === 0) return
        setDrafts((prev) => {
            let changed = false
            const next: Record<number, DraftEntry> = {}
            for (const [idStr, draft] of Object.entries(prev)) {
                const id = Number(idStr)
                const assembly = assembliesList.find((a) => a.id === id)
                if (assembly && assembly.revision === draft.revision) {
                    next[id] = draft
                } else {
                    changed = true
                }
            }
            return changed ? next : prev
        })
    }, [assembliesList])

    function updateDraft(updater: (steps: AssemblyStep[]) => AssemblyStep[]): void {
        if (!selectedAssembly) return
        setDrafts((prev) => ({
            ...prev,
            [selectedAssembly.id]: {
                revision: selectedAssembly.revision,
                steps: updater(draftSteps),
            },
        }))
    }

    const createMutation = useMutation({
        mutationFn: (data: {name: string; imageIndex: number}) =>
            assemblyRepository.createDspAssembly({...data, steps: []}),
        onSuccess: () => {
            toast.success('Сборка успешно создана')
            void client.invalidateQueries({queryKey: queryKeys.operations.assemblies})
            setDialogAssemblyOpen(false)
        },
        onError: (error: unknown) => {
            toast.error(error instanceof Error ? error.message : 'Ошибка при создании сборки')
        },
    })

    const updateMutation = useMutation({
        mutationFn: (data: {
            id: number
            expectedRevision: number
            name: string
            imageIndex: number
            steps: AssemblyStep[]
        }) => assemblyRepository.updateDspAssembly(data),
        onSuccess: (updated) => {
            toast.success('Сборка успешно сохранена')
            setDrafts((prev) => {
                const next = {...prev}
                delete next[updated.id]
                return next
            })
            void client.invalidateQueries({queryKey: queryKeys.operations.assemblies})
            setDialogAssemblyOpen(false)
        },
        onError: (error: unknown) => {
            toast.error(error instanceof Error ? error.message : 'Ошибка при сохранении сборки')
        },
    })

    const copyMutation = useMutation({
        mutationFn: (data: {id: number; expectedRevision: number; name: string}) =>
            assemblyRepository.copyDspAssembly(data),
        onSuccess: () => {
            toast.success('Сборка успешно скопирована')
            void client.invalidateQueries({queryKey: queryKeys.operations.assemblies})
            setDialogAssemblyOpen(false)
        },
        onError: (error: unknown) => {
            toast.error(error instanceof Error ? error.message : 'Ошибка при копировании сборки')
        },
    })

    const deleteMutation = useMutation({
        mutationFn: (data: {id: number; expectedRevision: number}) =>
            assemblyRepository.deleteDspAssembly(data),
        onSuccess: (_result, variables) => {
            toast.success('Сборка успешно удалена')
            setDrafts((prev) => {
                if (!(variables.id in prev)) return prev
                const next = {...prev}
                delete next[variables.id]
                return next
            })
            void client.invalidateQueries({queryKey: queryKeys.operations.assemblies})
            setSelectedId((current) => (current === variables.id ? null : current))
            setDialogAssemblyOpen(false)
        },
        onError: (error: unknown) => {
            toast.error(error instanceof Error ? error.message : 'Ошибка при удалении сборки')
        },
    })

    const saveStepsMutation = useMutation({
        mutationFn: (data: {
            id: number
            expectedRevision: number
            name: string
            imageIndex: number
            steps: AssemblyStep[]
        }) => assemblyRepository.updateDspAssembly(data),
        onSuccess: (updated) => {
            toast.success('Шаги сборки сохранены')
            setDrafts((prev) => {
                const next = {...prev}
                delete next[updated.id]
                return next
            })
            void client.invalidateQueries({queryKey: queryKeys.operations.assemblies})
        },
        onError: (error: unknown) => {
            toast.error(error instanceof Error ? error.message : 'Ошибка при сохранении шагов')
        },
    })

    function addStep(processor: ProcessorRecord): void {
        updateDraft((steps) => [
            ...steps,
            {
                processorId: processor.processorId,
                parameters: buildDefaultParameters(processor),
            },
        ])
    }

    function removeStep(index: number): void {
        updateDraft((steps) => steps.filter((_, current) => current !== index))
    }

    function moveStep(index: number, direction: -1 | 1): void {
        updateDraft((steps) => {
            const target = index + direction
            if (target < 0 || target >= steps.length) return steps
            const next = [...steps]
            const moved = next[index]
            const displaced = next[target]
            if (moved === undefined || displaced === undefined) return steps
            next[index] = displaced
            next[target] = moved
            return next
        })
    }

    function updateStep(index: number, parameters: Record<string, unknown>): void {
        updateDraft((steps) =>
            steps.map((step, current) =>
                current === index ? {processorId: step.processorId, parameters} : step,
            ),
        )
    }

    function revertSteps(): void {
        if (selectedId === null) return
        setDrafts((prev) => {
            if (!(selectedId in prev)) return prev
            const next = {...prev}
            delete next[selectedId]
            return next
        })
    }

    function saveSteps(): void {
        if (!selectedAssembly) return
        if (!dirty) {
            toast.info('Нет несохранённых изменений')
            return
        }
        saveStepsMutation.mutate({
            id: selectedAssembly.id,
            expectedRevision: selectedAssembly.revision,
            name: selectedAssembly.name,
            imageIndex: selectedAssembly.imageIndex,
            steps: draftSteps,
        })
    }

    return {
        assembliesQuery,
        assembliesList,
        contextActiveId,
        setContextActiveId,
        selectedId,
        setSelectedId,
        selectedAssembly,
        dialogAssemblyOpen,
        setDialogAssemblyOpen,
        dialogMode,
        setDialogMode,
        createMutation,
        updateMutation,
        copyMutation,
        deleteMutation,
        draftSteps,
        stepsDirty: dirty,
        addStep,
        removeStep,
        moveStep,
        updateStep,
        revertSteps,
        saveSteps,
        savingSteps: saveStepsMutation.isPending,
    }
}
