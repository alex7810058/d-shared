import {createContext, useContext, useLayoutEffect, useState, type ReactNode} from 'react'

import type {EtalonCard} from '@/entities/etalon'

type Draft = {
    id: number
    standardRevision?: number
    read: () => Record<string, unknown>
    acceptProperties?: (saved: EtalonCard) => boolean
}

function createDraftAccess() {
    let current: Draft | null = null
    return {
        read: () => current,
        publish(draft: Draft) {
            current = draft
            return () => {
                if (current === draft) current = null
            }
        },
    }
}

const ActiveDraft = createContext<ReturnType<typeof createDraftAccess> | null>(null)

/** Проверяет версию до записи свойств и передаёт редактору только подтверждённый результат. */
export function useStandardDraftSync() {
    const active = useContext(ActiveDraft)
    return (card: EtalonCard) => {
        const editor = () => {
            const draft = active?.read()
            if (!draft || draft.id !== card.etalonId || !draft.acceptProperties)
                throw Error('Дождитесь завершения операции в редакторе эталона.')
            if (draft.standardRevision !== card.revision)
                throw Error(
                    'Эталон изменился. Черновик блока и свойства относятся к разным версиям.',
                )
            return draft.acceptProperties
        }
        editor()
        return (saved: EtalonCard) => {
            if (!editor()(saved))
                throw Error('Эталон изменился. Правки блока остались в редакторе.')
        }
    }
}

export function ConfigurationDraftProvider({children}: {children: ReactNode}) {
    const [active] = useState(createDraftAccess)
    return <ActiveDraft.Provider value={active}>{children}</ActiveDraft.Provider>
}

/** Даёт проверке из свойств доступ к правкам открытого редактора до его закрытия. */
export function usePublishConfigurationDraft(draft: Draft | null) {
    const active = useContext(ActiveDraft)
    useLayoutEffect(() => {
        if (draft) return active?.publish(draft)
    }, [active, draft])
}

/** Сверяет вид объекта, ключ и ревизию при нажатии кнопки в окне свойств. */
export function useReadConfigurationDraft(id: number, standardRevision?: number) {
    const active = useContext(ActiveDraft)
    return () => {
        const draft = active?.read()
        if (
            !draft ||
            draft.id !== id ||
            (draft.standardRevision === undefined) !== (standardRevision === undefined)
        )
            return
        if (draft.standardRevision !== standardRevision) throw Error('ETALON_REVISION_CONFLICT')
        return draft.read()
    }
}
