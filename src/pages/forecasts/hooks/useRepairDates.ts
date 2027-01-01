import {zodResolver} from '@hookform/resolvers/zod'
import {useMutation, useQuery} from '@tanstack/react-query'
import {format, parseISO, subDays} from 'date-fns'
import {useEffect, useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'
import {z} from 'zod'

import {publishRepairDates} from '@/entities/block-repairs'
import {queryClient, queryKeys} from '@/shared/api'

import {getBlockRepairs, setBlockRepairs, type RepairDates} from '../api/block-repairs'

const repairDay = z.iso.date().nullable()
const repairDraft = z.object({
    selectedId: z.string().nullable(),
    common: repairDay,
    dates: z.array(z.object({blockId: z.string(), repairDate: repairDay})),
})

/** Пока окно открыто, изменения остаются в черновике. Общая дата применяется ко всем блокам. */
export function useRepairDraft(source: RepairDates) {
    const first = source.blocks.at(0)
    const fallback = source.firstDiagnosisDate
        ? subDays(parseISO(source.firstDiagnosisDate), 1)
        : undefined
    const initial = source.lastRepairDate ?? (fallback ? format(fallback, 'yyyy-MM-dd') : null)
    const {control, setValue, handleSubmit} = useForm<z.infer<typeof repairDraft>>({
        resolver: zodResolver(repairDraft),
        defaultValues: {
            selectedId: null,
            common: initial,
            dates: source.blocks.map(({blockId, repairDate}) => ({blockId, repairDate})),
        },
    })
    const [selectedId, common, dates] = useWatch({control, name: ['selectedId', 'common', 'dates']})
    const index = dates.findIndex((block) => block.blockId === selectedId)
    const value = selectedId ? dates[index]?.repairDate : common
    const changes = new Map(
        dates.map(({blockId, repairDate}) => [blockId, selectedId ? repairDate : common]),
    )
    function toggleBlocks(enabled: boolean) {
        setValue('selectedId', enabled && first ? first.blockId : null)
        setValue('common', initial)
    }
    function choose(date: Date) {
        const day = format(date, 'yyyy-MM-dd')
        if (index >= 0) setValue(`dates.${index}.repairDate`, day)
        else setValue('common', day)
    }
    return {
        selectedId,
        selectBlock: (id: string) => setValue('selectedId', id),
        toggleBlocks,
        choose,
        date: value ? parseISO(value) : undefined,
        changes,
        handleSubmit,
        canSave: !!first && (!!selectedId || !!common),
    }
}

/** Перечитывает даты при открытии и сбрасывает предыдущий прогноз только после сохранения. */
export function useRepairDates(uid: number, onSaved: () => void) {
    const [open, setOpen] = useState(false)
    const queryKey = queryKeys.forecasts.blockRepairs(uid)
    const query = useQuery({
        queryKey,
        queryFn: () => getBlockRepairs(uid),
        enabled: open,
        retry: false,
        staleTime: 0,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    })
    useEffect(() => {
        if (open && query.isError) toast.error('Не удалось загрузить даты ремонта')
    }, [open, query.isError])
    const save = useMutation({
        mutationKey: queryKeys.forecasts.setBlockRepairs(uid),
        mutationFn: ({
            source,
            changes,
        }: {
            source: RepairDates
            changes: ReadonlyMap<string, string | null>
        }) => setBlockRepairs(source, changes),
        onSuccess: async (result) => {
            const journal = {queryKey: queryKeys.journal.all(uid)}
            await Promise.all([
                publishRepairDates(queryClient, result),
                queryClient.cancelQueries(journal),
            ])
            void queryClient.invalidateQueries(journal)
            onSaved()
            setOpen(false)
        },
        onError: () =>
            toast.error(
                'Не удалось сохранить даты ремонта. Откройте окно заново, чтобы сверить даты.',
            ),
    })
    return {open, setOpen, query, save}
}
