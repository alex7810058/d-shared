import {useContext, useImperativeHandle, useLayoutEffect, useRef, useState} from 'react'

import type {loadAggregateScheme, SchemeAnnotation, SchemeKind} from '@/entities/aggregate'
import {useSessionStore} from '@/entities/session'

import {SchemeActionsContext, type SchemeTransition} from '../model/scheme-actions'
import {SchemeSaveDialog} from '../ui/SchemeSaveDialog'
import {previewArrows} from '../utils/scheme-areas'

type Scheme = Awaited<ReturnType<typeof loadAggregateScheme>>
type Arrow = Extract<SchemeAnnotation, {kind: 'note'}>
type Draft = {
    uid: number
    kind: SchemeKind
    sessionId: symbol | null
    changes: Map<string, Arrow>
    transition?: SchemeTransition
}

function useArrowDraft(uid: number, kind: SchemeKind) {
    const actions = useContext(SchemeActionsContext)
    const guard = actions?.beforeLeave
    const sessionId = useSessionStore((state) => state.sessionId)
    const [draft, setDraft] = useState<Draft>()
    const writing = useRef<Draft | null>(null)
    if (draft && (draft.uid !== uid || draft.kind !== kind || draft.sessionId !== sessionId))
        setDraft(undefined)

    useLayoutEffect(() => {
        return () => {
            writing.current = null
        }
    }, [uid, kind, sessionId])

    function leave(next: SchemeTransition) {
        if (!draft) next.proceed()
        else if (!draft.transition) setDraft({...draft, transition: next})
        // Повторная команда Назад использует ту же блокировку маршрутизатора.
        // Её сброс лишил бы уже открытый диалог возможности продолжить переход.
        else if (!draft.transition.cancel) next.cancel?.()
    }

    useImperativeHandle(draft ? guard : null, () => leave)

    async function saveAnnotation(change: SchemeAnnotation | readonly SchemeAnnotation[]) {
        if (!actions || actions.saving || sessionId !== useSessionStore.getState().sessionId)
            return false
        if (!('kind' in change) || change.kind !== 'note') return actions.saveAnnotation(change)
        if (change.scheme !== kind || draft?.transition) return false
        setDraft((previous) => ({
            uid,
            kind,
            sessionId,
            changes: new Map(previous?.changes).set(change.id, change),
        }))
        return true
    }

    function discard() {
        setDraft(undefined)
        draft?.transition?.proceed()
    }

    async function save() {
        if (!draft || !actions || writing.current) return
        writing.current = draft
        try {
            const saved = await actions.saveAnnotation([...draft.changes.values()])
            if (
                saved &&
                writing.current === draft &&
                sessionId === useSessionStore.getState().sessionId
            )
                discard()
        } finally {
            if (writing.current === draft) writing.current = null
        }
    }

    return {
        actions: actions && {...actions, saveAnnotation},
        draft,
        leave,
        dialog:
            draft?.transition && actions ? (
                <SchemeSaveDialog
                    saving={actions.saving}
                    save={() => void save()}
                    discard={discard}
                    cancel={() => {
                        draft.transition?.cancel?.()
                        setDraft({...draft, transition: undefined})
                    }}
                />
            ) : null,
    }
}

/** Удерживает изменения линий до решения оператора при уходе с текущей схемы. */
export function useSchemeArrows(
    uid: number,
    kind: SchemeKind,
    data: Scheme | undefined,
    select: (next: SchemeKind) => void,
) {
    const {actions, dialog, draft, leave} = useArrowDraft(uid, kind)
    return {
        actions,
        dialog,
        data: data && draft ? previewArrows(data, draft.kind, draft.changes) : data,
        select: (next: SchemeKind) => {
            if (next !== kind) leave({proceed: () => select(next)})
        },
    }
}
