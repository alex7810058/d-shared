import {zodResolver} from '@hookform/resolvers/zod'
import {useQuery} from '@tanstack/react-query'
import {format} from 'date-fns'
import {useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {z} from 'zod'

import {getBlockRepairs, type RepairDates} from '@/entities/block-repairs'
import {queryKeys} from '@/shared/api'

import type {Change, Entry} from '../api'
import {previewRepair} from '../utils/utils'

/** Загружает актуальные даты блоков при открытии формы ремонта. */
export function useRepairSource(uid: number) {
    return useQuery({
        queryKey: queryKeys.forecasts.blockRepairs(uid),
        queryFn: () => getBlockRepairs(uid),
        staleTime: 0,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    })
}

const repairDay = z.iso
    .date('Укажите дату ремонта')
    .refine((v) => v > '0001-01-01', 'Укажите дату ремонта')
const draft = z.object({
    text: z.string().trim().min(1, 'Введите текст записи').max(4000, 'Не больше 4000 символов'),
    repair: z
        .object({
            date: repairDay,
            selected: z.array(z.string()).min(1, 'Выберите хотя бы один блок'),
        })
        .optional(),
})

/** Ведёт черновик записи и рассчитывает предварительную дату для прогноза. */
export function useJournalDraft(
    submit: (change: Change) => void,
    entry?: Entry,
    dates?: RepairDates,
) {
    // Исходные даты должны остаться теми, которые оператор видел при открытии формы.
    const [source] = useState(dates)
    const [today] = useState(() => format(new Date(), 'yyyy-MM-dd'))
    const {
        register,
        control,
        setValue,
        handleSubmit,
        formState: {errors},
    } = useForm<z.infer<typeof draft>>({
        resolver: zodResolver(draft),
        defaultValues: {
            text: entry?.text ?? '',
            repair: source
                ? {
                      date: today,
                      selected: source.blocks.map((b) => b.blockId),
                  }
                : undefined,
        },
    })
    const repair = useWatch({control, name: 'repair'})
    const selected = repair?.selected ?? []
    function toggle(ids: string[]) {
        setValue('repair.selected', ids, {shouldValidate: true})
    }
    const onSubmit = handleSubmit(({text, repair}) => {
        if (entry) submit({action: 'edit', id: entry.id, version: entry.version, text})
        else if (source && repair) submit({action: 'repair', source, text, ...repair})
        else if (!source) submit({action: 'create', text})
    })
    const preview =
        source && repair && repairDay.safeParse(repair.date).success && selected.length
            ? previewRepair(source, selected, repair.date)
            : null
    return {register, errors, source, selected, toggle, preview, onSubmit}
}
