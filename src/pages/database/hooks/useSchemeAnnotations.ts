import {useMutation, useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'

import type {SchemeAnnotation} from '@/entities/aggregate'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {saveSchemeAnnotation} from '../api/scheme-annotations'

type Write = {
    uid: number
    change: SchemeAnnotation | readonly SchemeAnnotation[]
    current: () => boolean
}

/** Обновляет текущую схему и кэш рабочей базы только после подтверждения записи. */
export function useSchemeAnnotations(uid: number) {
    const client = useQueryClient()
    const sessionId = useSessionStore((state) => state.sessionId)
    const current = () => sessionId === useSessionStore.getState().sessionId
    const mutation = useMutation({
        mutationKey: queryKeys.database.updateAggregate,
        mutationFn: ({uid, change, current}: Write) => saveSchemeAnnotation(uid, change, current),
        onSuccess: async (saved, {uid, current}) => {
            if (!current()) return
            const units = queryKeys.equipment.units
            const aggregate = queryKeys.database.aggregate(uid)
            await Promise.all(
                [units, aggregate].map((queryKey) => client.cancelQueries({queryKey})),
            )
            if (!current()) return
            client.setQueryData(aggregate, [saved])
            client.setQueryData<unknown[]>(units, (rows) =>
                rows?.map((row) =>
                    row && typeof row === 'object' && 'id' in row && row.id === uid ? saved : row,
                ),
            )
            await client.invalidateQueries({queryKey: queryKeys.home.aggregateScheme(uid)})
        },
        onError: (_error, {current}) => {
            if (current()) toast.error('Не удалось сохранить пометку на схеме.')
        },
    })
    return {
        saving: mutation.isPending,
        saveAnnotation: async (change: Write['change']) => {
            if (!current() || client.isMutating({mutationKey: queryKeys.database.updateAggregate}))
                return false
            try {
                await mutation.mutateAsync({uid, current, change})
                return current()
            } catch {
                return false
            }
        },
    }
}
