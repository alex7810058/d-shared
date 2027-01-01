import {useInfiniteQuery, useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {toast} from 'sonner'

import {publishRepairDates} from '@/entities/block-repairs'
import {ApiResponseError, queryKeys} from '@/shared/api'

import {getHistory, getJournal, saveChange, type Change, type Entry} from '../api'

export type Panel =
    | {mode: 'create' | 'repair'}
    | {mode: 'edit' | 'delete' | 'restore' | 'history'; entry: Entry}

/** Управляет разделом и постраничным чтением журнала агрегата. */
export function useJournal(uid: number) {
    const [section, setSection] = useState<'active' | 'deleted'>('active')
    const [cursors, setCursors] = useState<string[]>([])
    const before = cursors.at(-1)
    const deleted = section === 'deleted'
    const list = useQuery({
        queryKey: queryKeys.journal.list(uid, deleted, before),
        gcTime: 0,
        refetchOnWindowFocus: false,
        queryFn: ({signal}) => getJournal(uid, deleted, signal, before),
        staleTime: 0,
        retry: false,
    })
    const next = list.data?.next
    function first() {
        setCursors([])
    }
    function switchSection(value: typeof section) {
        setSection(value)
        first()
    }
    return {
        section,
        switchSection,
        deleted,
        list,
        items: list.data?.items ?? [],
        before,
        first,
        older: next ? () => setCursors([...cursors, next]) : undefined,
        newer: before ? () => setCursors(cursors.slice(0, -1)) : undefined,
    }
}

/** Догружает ранние версии открытой записи. */
export function useJournalHistory(uid: number, id: string) {
    return useInfiniteQuery({
        queryKey: queryKeys.journal.history(uid, id),
        gcTime: 0,
        refetchOnWindowFocus: false,
        queryFn: ({pageParam, signal}) => getHistory(uid, id, signal, pageParam),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (page) => page.next,
        staleTime: 0,
        retry: false,
    })
}

/** Сохраняет изменения и обновляет журнал и даты ремонта. */
export function useJournalActions(uid: number, first: () => void) {
    const [panel, setPanel] = useState<Panel | null>(null)
    const client = useQueryClient()
    const mutation = useMutation({
        mutationKey: queryKeys.journal.change(uid),
        mutationFn: (change: Change) => saveChange(uid, change),
        onSuccess: async (dates, change) => {
            const adding = change.action === 'create' || change.action === 'repair'
            const journal = {
                queryKey: adding ? queryKeys.journal.list(uid, false) : queryKeys.journal.all(uid),
            }
            await Promise.all([
                client.cancelQueries(journal),
                dates ? publishRepairDates(client, dates) : undefined,
            ])
            if (adding) first()
            setPanel(null)
            void client.invalidateQueries(journal)
        },
        onError: (error) => {
            toast.error(
                error instanceof ApiResponseError
                    ? error.message
                    : 'Не удалось сохранить изменения. Проверьте журнал перед повторной попыткой.',
            )
            void client.invalidateQueries({queryKey: queryKeys.journal.all(uid)})
        },
    })
    return {panel, setPanel, submit: mutation.mutate, busy: mutation.isPending}
}
