import {useEffect, useRef, useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import type {SchemeObject} from '@/entities/diagnosis'
import {useSessionStore} from '@/entities/session'

import {type AggregateDraft} from '../api/aggregate-draft-api'
import {withAssignments} from '../api/assignment-cards'
import {fromStandard, type StandardEditor} from '../api/standard-draft'
import {sameConfiguration} from '../utils/configuration'
import {restoreFulcrumNumbers} from '../utils/fulcrum-numbering'
import {mergeMachineProperties} from '../utils/merge-machine-properties'
import {bearingConflict, nestedItems} from '../utils/nested-elements'
import {useAssignmentVersion} from './useAssignmentVersion'
import {useSchemeImages, type SchemeImageDraft} from './useSchemeImages'

type LoginDraft = {
    original: AggregateDraft
    draft: AggregateDraft
    standardDetails: StandardEditor['details'] | undefined
    schemes: SchemeImageDraft | undefined
    uncertain: boolean
    assignmentVersion?: Promise<string | undefined>
}

const loginDrafts = new Map<string, LoginDraft>()

/** Управляет формой, исходным состоянием и восстановлением черновика после входа. */
export function useAggregateEditorDraft(
    initial: AggregateDraft,
    standard?: StandardEditor,
    target?: SchemeObject,
) {
    const [{loginDraftKey, editorSessionId}] = useState(() => {
        const {user, sessionId} = useSessionStore.getState()
        return {
            // При записи отправляется вся конфигурация. Чужой черновик мог бы изменить скрытые поля.
            loginDraftKey: user
                ? JSON.stringify([
                      user.id,
                      standard?.nodeId ?? initial.id,
                      target?.kind,
                      target?.id,
                  ])
                : undefined,
            editorSessionId: sessionId,
        }
    })
    const [recovered] = useState(() => (loginDraftKey ? loginDrafts.get(loginDraftKey) : undefined))
    const [keepDraftForLogin, setKeepDraftForLogin] = useState(Boolean(recovered))
    const schemes = useSchemeImages(initial.id, standard?.images, recovered?.schemes)
    const [standardDetails, setStandardDetails] = useState(
        recovered?.standardDetails ?? standard?.details,
    )
    const [original, setOriginal] = useState(() => recovered?.original ?? withAssignments(initial))
    const assignmentVersion = useAssignmentVersion(original, recovered?.assignmentVersion)
    const version = assignmentVersion.selected
    const [nestedOpen, setNestedOpen] = useState(false)
    useEffect(() => {
        const conflicts = nestedItems(original.bearings).map(bearingConflict).filter(Boolean)
        if (conflicts.length) toast.error(conflicts.join(' '))
    }, [original.bearings])
    const [baseline, setBaseline] = useState(() => restoreFulcrumNumbers(original))
    const automaticStarts = useRef(new Map<string, {shaft: boolean; fulcrum: boolean}>())
    const [error, setError] = useState('')
    const [uncertain, setUncertain] = useState(
        Boolean(recovered && (recovered.uncertain || !sameConfiguration(original, initial))),
    )
    const form = useForm<{unit: AggregateDraft}>({
        defaultValues: {unit: recovered?.draft ?? baseline},
    })
    const draft = useWatch({control: form.control, name: 'unit'}) as AggregateDraft
    const dirty = !sameConfiguration(draft, baseline) || schemes.dirty
    const {functional, cinematic} = schemes.images
    useEffect(() => {
        if (!loginDraftKey) return
        const saveLoginDraft = (requiresCheck: boolean) => {
            loginDrafts.set(loginDraftKey, {
                original,
                draft,
                assignmentVersion: version.current,
                standardDetails,
                schemes: schemes.dirty
                    ? {before: schemes.before, images: {functional, cinematic}}
                    : undefined,
                uncertain: requiresCheck,
            })
        }
        const onSessionExpired = () => {
            if (dirty || uncertain || keepDraftForLogin) saveLoginDraft(true)
        }
        if (keepDraftForLogin) saveLoginDraft(uncertain)
        window.addEventListener('diez-session-expired', onSessionExpired)
        return () => window.removeEventListener('diez-session-expired', onSessionExpired)
    }, [
        loginDraftKey,
        keepDraftForLogin,
        dirty,
        original,
        draft,
        version,
        standardDetails,
        schemes.dirty,
        schemes.before,
        functional,
        cinematic,
        uncertain,
    ])
    const clearLoginDraft = () => {
        if (loginDraftKey) loginDrafts.delete(loginDraftKey)
        setKeepDraftForLogin(false)
    }
    const resetDraft = (saved: AggregateDraft) => {
        assignmentVersion.reset()
        automaticStarts.current.clear()
        setOriginal(saved)
        const restored = restoreFulcrumNumbers(saved)
        setBaseline(restored)
        form.reset({unit: restored})
    }
    const change = (next: AggregateDraft) => {
        if (
            version.current &&
            (!nestedItems(next.possible_defects).length ||
                sameConfiguration(next.possible_defects, original.possible_defects))
        )
            assignmentVersion.reset()
        form.setValue('unit', next, {shouldDirty: true})
        setError('')
    }
    const acceptProperties = (saved: AggregateDraft) => {
        if (!sameConfiguration(mergeMachineProperties(original, saved), saved)) return false
        setOriginal(saved)
        setBaseline(mergeMachineProperties(baseline, saved))
        form.setValue('unit', mergeMachineProperties(form.getValues('unit'), saved))
        return true
    }
    const acceptStandardProperties = (saved: StandardEditor['details']) => {
        if (
            !standardDetails ||
            standardDetails.etalonId !== saved.etalonId ||
            !sameConfiguration(saved.snapshot.images, standardDetails.snapshot.images) ||
            !acceptProperties(fromStandard(saved))
        )
            return false
        setStandardDetails(saved)
        return true
    }
    return {
        acceptStandardProperties,
        acceptProperties,
        assignmentVersion,
        nestedOpen,
        setNestedOpen,
        editorSessionId,
        keepDraftForLogin,
        schemes,
        standardDetails,
        setStandardDetails,
        original,
        baseline,
        automaticStarts,
        error,
        setError,
        uncertain,
        setUncertain,
        form,
        draft,
        dirty,
        clearLoginDraft,
        resetDraft,
        change,
    }
}
