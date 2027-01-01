import {skipToken, useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'

import type {TemporaryHighLimit} from '@/entities/diagnosis'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {parameterActivityRepository, type ParameterActivity} from '../api/parameter-activity'
import {matchesHighLimit, updateTemporaryHighLimits} from '../utils/utils'

type Change = {value: number | null; wholeUnit: boolean; temporary: boolean}
type Save = Change & {row: ParameterActivity; sessionId: symbol | null}
export type HighLimitControl = {
    value: number | null
    temporary: boolean
    change: (change: Change) => void
}

/** Сеансовые уставки живут в памяти клиента до выхода. Сохранённый диагноз не переписываем. */
export function useParameterHighLimit(
    uid: number,
    rows: ParameterActivity[] | undefined,
    canChange: () => boolean,
) {
    const client = useQueryClient()
    const key = queryKeys.home.temporaryHighLimits(uid)
    const session = useQuery<TemporaryHighLimit[]>({
        queryKey: key,
        queryFn: skipToken,
        staleTime: Infinity,
        gcTime: Infinity,
    })
    const update = (row: ParameterActivity, wholeUnit: boolean, highLimit: number | null) => {
        client.setQueryData<TemporaryHighLimit[]>(key, (current = []) =>
            updateTemporaryHighLimits(current, rows ?? [], row, wholeUnit, highLimit),
        )
    }
    const save = useMutation({
        mutationKey: queryKeys.home.setParameterHighLimit(uid),
        mutationFn: async ({row, value, wholeUnit, sessionId}: Save) => {
            if (sessionId !== useSessionStore.getState().sessionId) return
            return parameterActivityRepository.saveHighLimit(uid, row, wholeUnit, value)
        },
        onSuccess: async (saved, {row, wholeUnit, sessionId}) => {
            if (!saved || sessionId !== useSessionStore.getState().sessionId) return
            update(row, wholeUnit, null)
            await client.invalidateQueries({queryKey: queryKeys.home.parameterActivity(uid)})
        },
        onError: (error, {sessionId}) => {
            if (sessionId !== useSessionStore.getState().sessionId) return
            toast.error(error.message || 'Не удалось сохранить уставку')
        },
    })
    return (row: ParameterActivity): HighLimitControl | undefined => {
        if (row.highLimit === undefined) return undefined
        const local = session.data?.find((p) => matchesHighLimit(p, row, false))
        return {
            value: local?.highLimit ?? row.highLimit,
            temporary: !!local,
            change: (edit) => {
                if (!canChange()) return
                if (edit.temporary && edit.value !== null) update(row, edit.wholeUnit, edit.value)
                else save.mutate({row, ...edit, sessionId: useSessionStore.getState().sessionId})
            },
        }
    }
}
