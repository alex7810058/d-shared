import type {Dispatch, RefObject, SetStateAction} from 'react'
import {toast} from 'sonner'

import {routesRepository} from '../../../api/routes-repository'
import {standardPreviewRepository} from '../../../api/standard-preview-repository'
import type {DraftMutation, EditorMutation, Std500Replacement} from '../../../model/editor-mutation'
import type {MeasureRoute} from '../../../model/types'
import {std500EmptySaveReason} from '../../../utils/validation'
import {editorMutationRepository} from '../api/editor-mutation-repository'
import {
    appendStd500GroupItems,
    preserveStd500RemainingItems,
    replaceStd500GroupItems,
} from '../utils/std500-fulcrum'

type Setter<T> = Dispatch<SetStateAction<T>>
type Capabilities = Awaited<ReturnType<typeof routesRepository.getCapabilities>>

/** Изменяет состав черновика СТД-500 через генератор функций. */
export function useRouteDraftMutation({
    locked,
    std500,
    reason,
    uncertain,
    routeKind,
    draft,
    base,
    capabilities,
    setMutating,
    setDraft,
    setWarnings,
    setFormDirty,
    setRevision,
}: {
    locked: RefObject<boolean>
    std500: boolean
    reason: string
    uncertain: boolean
    routeKind: NonNullable<Capabilities['routeKinds']>[number]['kind'] | undefined
    draft: MeasureRoute
    base: MeasureRoute
    capabilities: {data: Capabilities | undefined}
    setMutating: Setter<boolean>
    setDraft: Setter<MeasureRoute>
    setWarnings: Setter<string[]>
    setFormDirty: Setter<boolean>
    setRevision: Setter<number>
}) {
    async function mutate(mutation: DraftMutation, source = draft, reportCollision = false) {
        if (locked.current || !std500 || reason || uncertain || !routeKind) return
        locked.current = true
        setMutating(true)
        try {
            const namedSource =
                !source.name.trim() && mutation.action.startsWith('add-')
                    ? {
                          ...source,
                          name: await standardPreviewRepository.getAggregateName(source.uid),
                      }
                    : source
            const replacing: Std500Replacement | null =
                mutation.action === 'replace-fulcrum-standard' ||
                mutation.action === 'replace-direction-standard' ||
                mutation.action === 'replace-function'
                    ? mutation
                    : null
            const serverMutation: EditorMutation = replacing
                ? replacing.action === 'replace-fulcrum-standard'
                    ? {action: 'add-fulcrum-standard', targetFulcrumNo: replacing.targetFulcrumNo}
                    : {
                          ...replacing,
                          action:
                              replacing.action === 'replace-direction-standard'
                                  ? 'add-direction-standard'
                                  : 'add-function',
                      }
                : (mutation as EditorMutation)
            // Генератор нормализует весь снимок. Передаём пустой состав, чтобы
            // сохранить параметры и порядок всех соседних функций из черновика.
            const adding =
                serverMutation.action === 'add-fulcrum-standard' ||
                serverMutation.action === 'add-direction-standard' ||
                serverMutation.action === 'add-function'
            const result = adding
                ? await editorMutationRepository.mutate(
                      {...namedSource, items: []},
                      serverMutation,
                      routeKind,
                  )
                : await editorMutationRepository.mutate(namedSource, serverMutation, routeKind)
            const next = replacing
                ? replaceStd500GroupItems(source, base, replacing, result.route)
                : adding
                  ? appendStd500GroupItems(namedSource, serverMutation, result.route)
                  : serverMutation.action === 'delete-item' ||
                      serverMutation.action === 'delete-direction' ||
                      serverMutation.action === 'delete-fulcrum'
                    ? preserveStd500RemainingItems(source, result.route)
                    : result.route
            setDraft(next)
            const emptySaveReason = std500EmptySaveReason(next, capabilities.data)
            if (emptySaveReason) toast.warning(emptySaveReason)
            setWarnings(result.warnings)
            for (const warning of result.warnings) {
                toast.warning(
                    warning === 'STD500_PASTE_DUPLICATE_SLOTS_NOT_SAVABLE'
                        ? 'В маршруте есть повторяющиеся функции. Удалите дубликаты перед сохранением.'
                        : `Предупреждение: ${warning}`,
                )
            }
            setFormDirty(false)
            setRevision((value) => value + 1)
            if (result.pasteSummary)
                toast.success(
                    `Добавлено функций: ${result.pasteSummary.appendedItemCount}. Удалено функций: ${result.pasteSummary.removedItemCount}.`,
                )
            return next
        } catch (error) {
            if (
                reportCollision &&
                error instanceof Error &&
                /^STD500_PASTE_COLLISION:\d+/.test(error.message)
            )
                throw error
            toast.error('Не удалось изменить маршрут', {
                description: error instanceof Error ? error.message : undefined,
            })
        } finally {
            setMutating(false)
            locked.current = false
        }
    }
    return mutate
}
