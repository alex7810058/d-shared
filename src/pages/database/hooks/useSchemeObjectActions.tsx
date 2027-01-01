import {useState} from 'react'

import type {SchemeObject, SchemeDiagnosis} from '@/entities/diagnosis'
import {useSessionStore} from '@/entities/session'

import {SchemePropertiesDialog} from '../ui/actions/SchemePropertiesDialog'

/** Открывает карточку выбранного объекта схемы. */
export function useSchemeObjectActions(uid: number) {
    const sessionId = useSessionStore((state) => state.sessionId)
    const [opened, setOpened] = useState<{
        uid: number
        sessionId: typeof sessionId
        target: SchemeObject
    }>()
    const [previous, setPrevious] = useState<{
        uid: number
        sessionId: typeof sessionId
        key: string
        values: Map<string, number>
    }>()
    if (opened && (opened.uid !== uid || opened.sessionId !== sessionId)) setOpened(undefined)
    if (previous && (previous.uid !== uid || previous.sessionId !== sessionId))
        setPrevious(undefined)
    return {
        showProperties: (target: SchemeObject) => setOpened({uid, sessionId, target}),
        renderProperties: (diagnosis?: SchemeDiagnosis) =>
            opened?.uid === uid ? (
                <SchemePropertiesDialog
                    key={JSON.stringify([uid, opened.target.kind, opened.target.id])}
                    uid={uid}
                    target={opened.target}
                    diagnosis={
                        diagnosis && {
                            ...diagnosis,
                            overrides:
                                previous && previous.key === diagnosis.diagnosisKey
                                    ? previous.values
                                    : new Map(),
                            apply: (values) => {
                                const key = diagnosis.diagnosisKey
                                if (key) setPrevious({uid, sessionId, key, values})
                            },
                        }
                    }
                    close={() => setOpened(undefined)}
                />
            ) : null,
    }
}
