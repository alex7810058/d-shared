import {useQueryClient} from '@tanstack/react-query'
import {useRef, useState} from 'react'
import {toast} from 'sonner'

import {etalonNodeId, invalidateEtalons, type EtalonCard} from '@/entities/etalon'
import {useStandardDraftSync} from '@/entities/machine-properties'
import {queryKeys} from '@/shared/api'

import {standardActions, StandardNameConflict, UnconfirmedCreation} from '../api/standard-actions'
import type {StandardProperties} from '../model/standard-properties'
import {useForgetEquipment} from './useEquipmentSelection'

function actionError(error: unknown) {
    if (error instanceof Error) {
        if (error.message.includes('ETALON_NOT_FOUND')) return 'Эталон удалён или недоступен.'
        if (error.message.includes('ETALON_REVISION_CONFLICT'))
            return 'Эталон изменился. Обновите список эталонов.'
        if (/^[А-Яа-яЁё]/.test(error.message) && !/[A-Z]+_[A-Z]+/.test(error.message))
            return error.message
    }
    return 'Не удалось выполнить операцию с эталоном.'
}

type Dialog = 'create' | 'properties' | 'delete' | null

/** Управляет диалогами и операциями выбранного узла дерева эталонов. */
export function useStandardActions(
    nodeId: string,
    refresh: () => void,
    onCreate?: (id: string) => void,
    syncEditor = false,
) {
    const startSync = useStandardDraftSync()
    const [dialog, show] = useState<Dialog>(null)
    const [card, setCard] = useState<EtalonCard | null>(null)
    const [uncertain, setUncertain] = useState(false)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const client = useQueryClient()
    const forget = useForgetEquipment()
    const saving = useRef(false)

    function setDialog(next: Dialog) {
        setCard(null)
        setError('')
        setUncertain(false)
        show(next)
    }

    async function run(action: () => Promise<void>) {
        setBusy(true)
        setError('')
        try {
            await action()
        } catch (e) {
            const message = actionError(e)
            setError(message)
            toast.error(message)
        } finally {
            setBusy(false)
        }
    }

    function openProperties() {
        setDialog('properties')
        reloadProperties()
    }

    function reloadProperties() {
        void run(async () => setCard(await standardActions.get(nodeId)))
    }

    async function save(
        properties: StandardProperties,
        parentId: string | null,
        onNameError: (message: string) => void,
    ) {
        if (uncertain || busy || saving.current) return
        const creating = dialog === 'create'
        let createdId: string | undefined
        saving.current = true
        await run(async () => {
            if (creating) {
                try {
                    createdId = etalonNodeId(
                        (await standardActions.create(parentId, properties)).etalonId,
                    )
                } catch (e) {
                    if (e instanceof StandardNameConflict) {
                        onNameError(e.message)
                        toast.error(e.message)
                        return
                    }
                    if (e instanceof UnconfirmedCreation) {
                        setUncertain(true)
                        await invalidateEtalons(client)
                    }
                    throw e
                }
            } else {
                if (!card) throw Error('Свойства эталона не загружены')
                const sync = syncEditor ? startSync(card) : undefined
                const saved = await standardActions.save(card, properties)
                sync?.(saved)
            }
            setDialog(null)
            await invalidateEtalons(client, creating ? undefined : nodeId)
            if (createdId) onCreate?.(createdId)
        })
        saving.current = false
    }

    function remove(folderId: string | null, revision?: number) {
        void run(async () => {
            if (folderId !== null) {
                await standardActions.removeCategory(folderId)
                forget(nodeId)
                refresh()
            } else {
                await standardActions.remove(nodeId, revision)
                forget(nodeId, queryKeys.database.standard(nodeId))
                await invalidateEtalons(client)
            }
            setDialog(null)
        })
    }

    return {
        dialog,
        setDialog,
        data: card,
        error,
        busy,
        remove,
        openProperties,
        reloadProperties,
        save,
        uncertain,
    }
}
