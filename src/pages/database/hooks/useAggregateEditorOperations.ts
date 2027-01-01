import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {toast} from 'sonner'

import {invalidateEtalons} from '@/entities/etalon'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {MasterShaftSaveError} from '../api/master-shaft'
import {
    AggregateConflictError,
    AggregateReloadRequiredError,
    isAggregateSessionError,
} from '../api/save-errors'
import {saveAggregateWithSchemes} from '../api/scheme-save'
import {loadStandardDraft, saveStandardDraft} from '../api/standard-draft'
import {missingTransmissionWarning, prepareDraft} from '../utils/draft-validation'
import {fulcrumRenumber} from '../utils/renumber-fulcrums'
import {useAggregateEditorCache} from './useAggregateEditorCache'
import {type useAggregateEditorDraft} from './useAggregateEditorDraft'

type DraftState = ReturnType<typeof useAggregateEditorDraft>
type Standard = Parameters<typeof useAggregateEditorDraft>[1]

/** Записывает и перечитывает данные редактора, обновляя кэш. */
export function useAggregateEditorOperations(state: DraftState, standard: Standard) {
    const {
        editorSessionId,
        schemes,
        standardDetails,
        setStandardDetails,
        original,
        baseline,
        automaticStarts,
        setError,
        setUncertain,
        form,
        dirty,
        clearLoginDraft,
        resetDraft,
    } = state
    const [reloading, setReloading] = useState(false)
    const [revision, setRevision] = useState(0)
    const [saveRevision, setSaveRevision] = useState(0)
    const [resetRevision, setResetRevision] = useState(0)
    const client = useQueryClient()
    const reportError = (message: string) => {
        setError(message)
        toast.error(message)
    }
    const isCurrentSession = () => useSessionStore.getState().sessionId === editorSessionId
    const reportSessionError = (failure: unknown) => {
        if (!isAggregateSessionError(failure)) return false
        if (editorSessionId && isCurrentSession()) useSessionStore.getState().expireSession()
        return true
    }
    const save = useMutation({
        mutationKey: standard
            ? queryKeys.database.updateStandard
            : queryKeys.database.updateAggregate,
        mutationFn: async () => {
            const draft = prepareDraft(baseline, form.getValues('unit'))
            // TODO(№22, DEC-008) Сопоставить исходную и новую конфигурации для коррекции
            // основного маршрута с учётом прибора и ручных настроек. Отдельно учесть эталон R13.
            const next = await state.assignmentVersion.prepare(draft)
            const images = schemes.images
            const imagesChanged = schemes.dirty
            if (standard) {
                if (!standardDetails) throw Error('Данные эталона не загружены.')
                const savedStandard = await saveStandardDraft(
                    standard.nodeId,
                    standardDetails,
                    next,
                    images,
                )
                return {
                    savedStandard,
                    images: savedStandard.images,
                    imagesChanged,
                    rows: undefined,
                    renumbered: false,
                }
            }
            const renumbered = !!fulcrumRenumber(original, next)
            const saved = imagesChanged
                ? await saveAggregateWithSchemes(original, next, schemes.before, images)
                : {
                      rows: await aggregateDraftApi.save(
                          original,
                          next,
                          undefined,
                          isCurrentSession,
                      ),
                      images,
                  }
            return {...saved, imagesChanged, savedStandard: undefined, renumbered}
        },
        onMutate: () => {
            setError('')
        },
        onSuccess: async ({rows, images, imagesChanged, savedStandard, renumbered}) => {
            if (!isCurrentSession()) return
            clearLoginDraft()
            setUncertain(false)
            const saved = savedStandard
                ? savedStandard.draft
                : aggregateDraftApi.parse(rows, original.id)
            if (savedStandard) setStandardDetails(savedStandard.details)
            resetDraft(saved)
            if (imagesChanged) {
                if (!savedStandard)
                    await client.cancelQueries({
                        queryKey: queryKeys.equipment.schemeImages(original.id),
                    })
                if (!isCurrentSession()) return
                schemes.commit(images)
            }
            setSaveRevision((value) => value + 1)
            setRevision((value) => value + 1)
            if (savedStandard) {
                const queryKey = queryKeys.database.standard(standard!.nodeId)
                await client.cancelQueries({queryKey})
                if (!isCurrentSession()) return
                client.setQueryData(queryKey, savedStandard)
                await invalidateEtalons(client)
            } else {
                const blockRenamed = original.blocks.some((before) =>
                    saved.blocks.some(
                        (after) => before.id === after.id && before.name !== after.name,
                    ),
                )
                await syncAggregateCache(rows, renumbered, blockRenamed)
                if (!isCurrentSession()) return
                const warning = missingTransmissionWarning(saved.shafts)
                if (warning) toast.warning(warning)
            }
        },
        onError: (failure) => {
            if (!isCurrentSession()) return
            if (failure instanceof AggregateReloadRequiredError) setUncertain(true)
            if (reportSessionError(failure)) return
            state.assignmentVersion.refreshOnRefusal(failure)
            if (
                standard ||
                failure instanceof AggregateConflictError ||
                !(failure instanceof AggregateReloadRequiredError)
            ) {
                reportError(failure.message)
                return
            }
            toast.error(
                failure instanceof MasterShaftSaveError
                    ? failure.message
                    : 'Не удалось подтвердить сохранение. Правки остались в редакторе.',
            )
            void client.invalidateQueries({
                queryKey: queryKeys.equipment.schemeImages(original.id),
            })
            void client.invalidateQueries({
                queryKey: queryKeys.home.aggregateScheme(original.id),
            })
        },
    })
    const busy = save.isPending || reloading
    const syncAggregateCache = useAggregateEditorCache(state, busy, standard?.nodeId, () => {
        setRevision((value) => value + 1)
        setResetRevision((value) => value + 1)
    })
    const canSave = dirty && !busy && !schemes.pending && !(standard && state.uncertain)
    const reload = async () => {
        setReloading(true)
        try {
            const loaded = standard ? await loadStandardDraft(standard.nodeId) : undefined
            const rows = standard ? undefined : await aggregateDraftApi.read(original.id)
            const saved = loaded ? loaded.draft : aggregateDraftApi.parse(rows, original.id)
            if (loaded && standard) {
                setStandardDetails(loaded.details)
                schemes.commit(loaded.images)
                client.setQueryData(queryKeys.database.standard(standard.nodeId), loaded)
            } else await schemes.reload()
            resetDraft(saved)
            clearLoginDraft()
            setRevision((value) => value + 1)
            setResetRevision((value) => value + 1)
            setUncertain(false)
            setError('')
            toast.success('Данные обновлены.')
            if (standard) await invalidateEtalons(client)
            else await syncAggregateCache(rows)
        } catch (failure) {
            if (!reportSessionError(failure))
                reportError('Не удалось обновить данные. Изменения остались в редакторе.')
        } finally {
            setReloading(false)
        }
    }
    const cancel = () => {
        state.assignmentVersion.reset()
        clearLoginDraft()
        automaticStarts.current.clear()
        form.reset({unit: baseline})
        schemes.cancel()
        save.reset()
        setRevision((value) => value + 1)
        setResetRevision((value) => value + 1)
        setError('')
    }
    return {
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
    }
}
