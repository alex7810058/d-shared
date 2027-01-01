import {useQuery, useQueryClient, useMutation} from '@tanstack/react-query'
import {useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {getNatsErrorMessage, queryKeys} from '@/shared/api'

import {orderApi, type Work} from '../api/orders'

type Action = {kind: 'edit' | 'delete'; index: number} | {kind: 'add' | 'auto'}
type Session = {sessionId: symbol | null}
type Change = Session & {expected: Work[]; items: Work[]}
const keys = queryKeys.orders

function current({sessionId}: Session) {
    return useSessionStore.getState().sessionId === sessionId
}

/** Привязывает редактор к исходному списку и сохраняет каждое подтверждённое изменение. */
export function useOrderWorks(
    uid: number,
    runId: number,
    onEditingChange: (editing: boolean) => void,
) {
    const client = useQueryClient()
    const sessionId = useSessionStore((state) => state.sessionId)
    const key = keys.jobs(uid, runId)
    const api = orderApi(uid, runId)
    const [dialog, setDialog] = useState<Action & Session & {original: Work[]}>()
    const [undo, setUndo] = useState<Change>()
    const jobs = useQuery({queryKey: key, queryFn: api.read, staleTime: 0, retry: false})
    const save = useMutation({
        mutationKey: keys.save(uid, runId),
        retry: false,
        mutationFn: async (change: Change) =>
            current(change) && api.save(change.items, change.expected, () => current(change)),
        onSuccess: async (data, change) => {
            if (!data || !current(change)) return
            await client.cancelQueries({queryKey: key})
            if (current(change)) client.setQueryData(key, data)
        },
        onError: (err, change) => {
            if (!current(change)) return
            const message = getNatsErrorMessage(err)
            if (message.includes('DIAES_REPAIR_JOBS_CHANGED')) {
                close()
                setUndo(undefined)
                toast.warning(
                    'Список работ изменился. Проверьте обновлённый наряд перед повторной правкой.',
                )
            } else toast.error('Не удалось сохранить работы', {description: message})
            void client.invalidateQueries({queryKey: key})
        },
    })
    const works = jobs.data ?? []
    function close() {
        setDialog(undefined)
        onEditingChange(false)
    }
    function send(change: Change, revert = false) {
        if (save.isPending || !current(change)) return
        save.mutate(change, {
            onSuccess: (items) => {
                if (!items || !current(change)) return
                setUndo(revert ? undefined : {sessionId, items: change.expected, expected: items})
                close()
            },
        })
    }
    return {
        jobs,
        works,
        dialog,
        busy: save.isPending,
        open: (action: Action) => {
            onEditingChange(true)
            setDialog({...action, original: works, sessionId})
        },
        close,
        save: (items: Work[]) => {
            if (dialog) send({sessionId: dialog.sessionId, expected: dialog.original, items})
        },
        undo:
            undo?.sessionId === sessionId && JSON.stringify(undo.expected) === JSON.stringify(works)
                ? () => send(undo, true)
                : undefined,
    }
}
