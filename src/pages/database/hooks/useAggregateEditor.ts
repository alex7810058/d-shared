import {useEffect, useRef} from 'react'
import {useSearchParams, type Blocker} from 'react-router'
import {toast} from 'sonner'

import type {SchemeObject} from '@/entities/diagnosis'
import {usePublishConfigurationDraft} from '@/entities/machine-properties'

import {type AggregateDraft} from '../api/aggregate-draft-api'
import {firstDraftMaster} from '../api/master-shaft'
import {processorFulcrumWarning} from '../api/processor-fulcrums'
import {standardMasterNumber, type StandardEditor} from '../api/standard-draft'
import {sameConfiguration} from '../utils/configuration'
import {appendItem} from '../utils/draft-add-item'
import {patchItem} from '../utils/draft-patch-item'
import {removeBlock} from '../utils/draft-remove-block'
import {removeItem} from '../utils/draft-remove-item'
import {draftForCheck, transmissionParameterWarning} from '../utils/draft-validation'
import {nestedItems} from '../utils/nested-elements'
import {type DraftCollection, type DraftItem} from '../utils/utils'
import {useAggregateEditorDraft} from './useAggregateEditorDraft'
import {useAggregateEditorGuard} from './useAggregateEditorGuard'
import {useAggregateEditorOperations} from './useAggregateEditorOperations'
import {useDraftAdditions} from './useDraftAdditions'
import {useShaftBlockChanges} from './useShaftBlockChanges'

export const blockTabs = [
    {id: 'general', label: 'Общие'},
    {id: 'transmissions', label: 'Передачи'},
    {id: 'shafts', label: 'Валы'},
    {id: 'fulcrums', label: 'Опоры'},
    {id: 'defects', label: 'Дефекты'},
] as const

/** Связывает проверку из карточки свойств с текущей ревизией черновика. */
function useEditorConfiguration(state: ReturnType<typeof useAggregateEditorDraft>, busy: boolean) {
    const {draft, dirty, uncertain, standardDetails} = state
    const standardRevision = standardDetails?.revision
    const readConfiguration = (blockId?: string) => draftForCheck(draft, blockId)
    usePublishConfigurationDraft(
        dirty
            ? {
                  id: draft.id,
                  standardRevision,
                  read: readConfiguration,
                  acceptProperties:
                      standardDetails && !busy && !uncertain
                          ? state.acceptStandardProperties
                          : undefined,
              }
            : null,
    )
    return {standardRevision, readConfiguration}
}

/** Ведёт единый черновик агрегата, запись и защиту навигации. */
export function useAggregateEditor(
    initial: AggregateDraft,
    standard?: StandardEditor,
    scope?: {blockId: string; target: SchemeObject; tab: string; setTab: (value: string) => void},
) {
    const state = useAggregateEditorDraft(initial, standard, scope?.target)
    const {
        keepDraftForLogin,
        schemes,
        original,
        automaticStarts,
        error,
        uncertain,
        draft,
        dirty,
        change,
    } = state
    const {
        client,
        reportError,
        reportSessionError,
        save,
        reload,
        cancel,
        busy,
        canSave,
        revision,
        saveRevision,
        resetRevision,
    } = useAggregateEditorOperations(state, standard)
    const [params, setParams] = useSearchParams()
    const block = scope
        ? draft.blocks.find((b) => b.id === scope.blockId)
        : (draft.blocks.find((b) => b.id === params.get('dbBlock')) ?? draft.blocks[0])
    const changes = useShaftBlockChanges(revision)
    const additions = useDraftAdditions(revision)
    const tabs = blockTabs
    const tab = tabs.find((t) => t.id === (scope?.tab ?? params.get('dbTab')))?.id ?? 'general'
    const pendingStarts = useRef(new Map<string, number>())
    const previousView = useRef({tab, blockId: block?.id})
    useEffect(() => {
        const previous = previousView.current
        previousView.current = {tab, blockId: block?.id}
        if (previous.tab !== 'transmissions' || tab === previous.tab) return
        const warning = draft.transmissions
            .filter((item) => item.block === previous.blockId)
            .map(transmissionParameterWarning)
            .find(Boolean)
        if (warning) toast.warning(warning)
    }, [block?.id, draft.transmissions, tab])
    const guarded = dirty || busy || uncertain || schemes.pending || state.nestedOpen
    useAggregateEditorGuard({
        guarded,
        dirty,
        busy,
        uncertain,
        schemesPending: schemes.pending,
        keepDraftForLogin,
    })
    const act = (operation: () => AggregateDraft) => {
        try {
            change(operation())
        } catch (failure) {
            reportError(
                failure instanceof Error ? failure.message : 'Не удалось изменить конфигурацию.',
            )
        }
    }
    const checkFulcrums = (defect: DraftItem, nameUnverified = false) =>
        processorFulcrumWarning(client, defect, {
            standard: state.standardDetails,
            original: nestedItems(original.possible_defects).find((row) => row.id === defect.id),
            nameUnverified,
        })
    const url = (key: string, value: string) =>
        setParams((current) => {
            const next = new URLSearchParams(current)
            next.set(key, value)
            return next
        })
    const {standardRevision, readConfiguration} = useEditorConfiguration(state, busy)
    return {
        original,
        baseline: state.baseline,
        standardRevision,
        readConfiguration,
        firstMasterShaftNo: state.standardDetails
            ? standardMasterNumber(
                  original,
                  draft,
                  state.standardDetails.snapshot.properties.masterShaftNo,
              )
            : firstDraftMaster(original.shafts, draft.shafts),
        revision,
        saveRevision,
        resetRevision,
        setNestedOpen: state.setNestedOpen,
        captureAssignmentVersion: state.assignmentVersion.capture,
        warnOnDefectLeave: async (defect: DraftItem) => {
            try {
                const warning = await checkFulcrums(defect)
                if (warning) toast.warning(warning)
            } catch (failure) {
                reportSessionError(failure)
            }
        },
        warnOnDefects: async (defects: DraftItem[]) => {
            try {
                const warnings = await Promise.all(
                    defects.map((defect) => checkFulcrums(defect, true)),
                )
                const messages = warnings.filter((warning) => warning !== undefined)
                if (messages.length) toast.warning(messages.join(' '))
            } catch (failure) {
                reportSessionError(failure)
            }
        },
        schemes,
        draft,
        block,
        tab,
        tabs,
        dirty,
        busy,
        canSave,
        error,
        guarded,
        setTab: scope?.setTab ?? ((value: string) => url('dbTab', value)),
        selectBlock: (id: string) => url('dbBlock', id),
        change: (next: AggregateDraft, supplementShaftId?: string) => {
            if (supplementShaftId && block) changes.anchor(block, next, supplementShaftId)
            change(next)
        },
        cancelAddition: (collection: 'shafts' | 'fulcrums', id: string) =>
            act(() => {
                const next = additions.cancel(draft, collection, id)
                return block && collection === 'shafts' ? changes.restore(next, block.id, id) : next
            }),
        confirmAddition: additions.confirm,
        field: (collection: DraftCollection, id: string, key: string, value: unknown) => {
            const auto = automaticStarts.current.get(id) ?? {shaft: true, fulcrum: true}
            if (collection === 'blocks') {
                changes.manual(id, key)
                automaticStarts.current.set(id, auto)
                if (key === 'first_shaft') auto.shaft = false
                if (key === 'first_fulcrum') auto.fulcrum = false
            }
            if (collection === 'blocks' && key === 'first_fulcrum') {
                // При очистке поля до ввода нового числа смещение ещё не меняется.
                const current = Number(
                    draft.blocks.find((row) => row.id === id)?.first_fulcrum ?? 1,
                )
                if (current > 0 && current <= 65535) pendingStarts.current.set(id, current)
                change(patchItem(draft, collection, id, key, value, pendingStarts.current.get(id)))
                return
            }
            change(patchItem(draft, collection, id, key, value))
        },
        add: (collection: DraftCollection) =>
            act(() => {
                const next = appendItem(draft, collection, block?.id ?? '', original.shafts, {
                    ...(automaticStarts.current.get(block?.id ?? '') ?? {
                        shaft: true,
                        fulcrum: true,
                    }),
                })
                if (collection === 'shafts' || collection === 'fulcrums')
                    additions.remember(draft, next)
                if (collection === 'shafts' && block) changes.add(block, next)
                if (collection === 'blocks') {
                    const id = next.blocks.at(-1)?.id
                    if (id) {
                        automaticStarts.current.set(id, {shaft: true, fulcrum: true})
                        url('dbBlock', id)
                    }
                }
                return next
            }),
        remove: (collection: DraftCollection, id: string) =>
            act(() => {
                const next =
                    collection === 'blocks'
                        ? removeBlock(draft, id, original)
                        : removeItem(draft, collection, id)
                if (collection === 'blocks' && Array.isArray(next.possible_defects)) {
                    const previous = Array.isArray(draft.possible_defects)
                        ? draft.possible_defects
                        : []
                    const hidden = next.possible_defects.some((defect) => {
                        if (!defect || typeof defect !== 'object' || defect.block) return false
                        const refs = defect.fulcrumIds
                        const old = previous.find((item) => item?.id === defect.id)
                        const oldRefs = old?.fulcrumIds
                        return (
                            Array.isArray(refs) &&
                            refs.length === 0 &&
                            Array.isArray(oldRefs) &&
                            oldRefs.length > 0
                        )
                    })
                    if (hidden)
                        toast.warning(
                            'Дефект без указанного блока остался без опор и не будет виден в списке. Требуется восстановить его принадлежность.',
                        )
                }
                if (
                    (collection === 'fulcrums' ||
                        collection === 'shafts' ||
                        collection === 'blocks') &&
                    !sameConfiguration(next.possible_defects, draft.possible_defects)
                )
                    toast.warning('Проверьте правила расчёта дефектов')
                return next
            }),
        save: () => save.mutate(),
        discardProperties: state.clearLoginDraft,
        saveProperties: (onSuccess: () => void) => save.mutate(undefined, {onSuccess}),
        saveAndLeave: async (blocker: Blocker) => {
            if (!canSave || blocker.state !== 'blocked') return
            try {
                await save.mutateAsync()
            } catch {
                // Ошибка сохранения отображается в диалоге.
                return
            }
            blocker.proceed()
        },
        cancel: () => (uncertain ? void reload() : cancel()),
        discardAndLeave: (blocker: Blocker) => {
            if (busy || blocker.state !== 'blocked') return
            cancel()
            blocker.proceed()
        },
    }
}
export type AggregateEditorState = ReturnType<typeof useAggregateEditor>
export type {DraftItem}
