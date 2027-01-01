import {useIsMutating, useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {createContext} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {parameterActivityRepository, type ParameterActivity} from '../api/parameter-activity'
import type {DiagnosisParameter} from '../model/diagnosis'
import {findParameterActivity} from '../utils/utils'
import {useParameterHighLimit} from './useParameterHighLimit'

type ActivityChange = {row: ParameterActivity; sessionId: symbol | null}

/** Обе таблицы используют одну настройку. Значения и признаки архивного расчёта не меняются. */
export function useParameterActivity(uid: number, active: boolean) {
    const client = useQueryClient()
    const key = queryKeys.home.parameterActivity(uid)
    const sessionId = useSessionStore((state) => state.sessionId)
    const activity = {mutationKey: queryKeys.home.setParameterActivity(uid), exact: true}
    const limit = {mutationKey: queryKeys.home.setParameterHighLimit(uid), exact: true}
    const pending = useIsMutating(activity) + useIsMutating(limit) > 0
    // Вторая таблица может вызвать обработчик до перерисовки после первой правки.
    const canChange = () =>
        sessionId === useSessionStore.getState().sessionId &&
        !client.isMutating(activity) &&
        !client.isMutating(limit)
    const query = useQuery({
        queryKey: key,
        staleTime: 0,
        queryFn: async () => {
            try {
                return await parameterActivityRepository.get(uid)
            } catch (error) {
                if (sessionId === useSessionStore.getState().sessionId)
                    toast.error('Не удалось прочитать настройку параметра')
                throw error
            }
        },
        enabled: active,
        retry: false,
    })
    const mutation = useMutation({
        mutationKey: activity.mutationKey,
        mutationFn: async ({row, sessionId}: ActivityChange) => {
            if (sessionId !== useSessionStore.getState().sessionId) return
            return parameterActivityRepository.set(uid, row)
        },
        onSuccess: async (rows, {sessionId}) => {
            if (!rows || sessionId !== useSessionStore.getState().sessionId) return
            await client.cancelQueries({queryKey: key})
            if (sessionId !== useSessionStore.getState().sessionId) return
            client.setQueryData(key, rows)
        },
        onError: (error, {sessionId}) => {
            if (sessionId !== useSessionStore.getState().sessionId) return
            toast.error(error.message || 'Не удалось сохранить активность параметра')
            void client.invalidateQueries({queryKey: key})
        },
    })
    const highLimit = useParameterHighLimit(uid, query.data, canChange)
    if (!active) return null
    return (p: DiagnosisParameter) => {
        const row = findParameterActivity(p.source, query.data)
        const reason =
            query.isPending || query.isFetching
                ? 'Загрузка настройки параметра'
                : query.isError
                  ? 'Не удалось прочитать настройку параметра'
                  : !row
                    ? 'Не удалось однозначно определить параметр на опоре с этой целью'
                    : row.reason
        return {
            enabled: row?.enabled,
            // Legacy исключает ScalarDP из правки обеих колонок. API перечисляет
            // допустимые адреса в highLimits, включая адреса без заданной уставки.
            // У составных параметров различаем результаты повторных вычислений.
            valueAddress:
                row && row.highLimit !== undefined && !row.reason
                    ? JSON.stringify([
                          row.fulcrumId,
                          row.referenceParameterId,
                          row.targetNo,
                          p.value,
                          p.low,
                          p.high,
                      ])
                    : undefined,
            highLimit: row && !reason && !pending ? highLimit(row) : undefined,
            title:
                reason ??
                (p.locatorConfiguredEnabled === false
                    ? 'Участие в следующих расчётах агрегата. В этом правиле связь отключена'
                    : 'Участие параметра в следующих расчётах агрегата'),
            change:
                row && !reason && !pending
                    ? (enabled: boolean) => {
                          if (canChange()) mutation.mutate({row: {...row, enabled}, sessionId})
                      }
                    : undefined,
        }
    }
}

export const ParameterActivityContext = createContext<ReturnType<typeof useParameterActivity>>(null)
