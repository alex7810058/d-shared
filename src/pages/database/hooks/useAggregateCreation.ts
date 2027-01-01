import {zodResolver} from '@hookform/resolvers/zod'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'

import {etalonApi, type EtalonCard, type EtalonSummary} from '@/entities/etalon'
import {queryKeys} from '@/shared/api'

import {AggregateNameError} from '../api/aggregate-copy-errors'
import {aggregateRepository} from '../api/aggregate-repository'
import {checkCopy} from '../api/check-copy'
import {
    AggregateUnitIdError,
    createFromStandard,
    StaleStandardError,
    CreatedAggregateUnconfirmedError,
} from '../api/create-from-standard'
import {
    createSchema,
    initialMachine,
    type CreateInput,
    type CreateValues,
} from '../model/aggregate-creation'
import {creationPreset, creationRequest} from '../utils/aggregate-creation'
import {useCopySession} from './useCopySession'

export type CreationProps = {
    placementId: number
    afterUnitId?: number | null
    close: () => void
    onCreated?: (id: number) => void
}

/** Собирает поля одной карточки и сохраняет их вместе с новой машиной. */
export function useAggregateCreation({
    placementId,
    afterUnitId = null,
    close,
    onCreated,
}: CreationProps) {
    const {isCurrent} = useCopySession()
    const [card, setCard] = useState<EtalonCard | null>(null)
    const [loading, setLoading] = useState(false)
    const form = useForm<CreateInput, unknown, CreateValues>({
        resolver: zodResolver(createSchema(card)),
        defaultValues: {...initialMachine(null), standard: null},
    })
    const catalog = useQuery({
        queryKey: queryKeys.etalonCreationOptions,
        queryFn: etalonApi.catalog,
        retry: false,
    })
    const client = useQueryClient()
    const save = useMutation({
        mutationKey: queryKeys.database.createAggregate,
        mutationFn: (values: CreateValues) => {
            const request = creationRequest(values, card, placementId, afterUnitId)
            return request.standard
                ? createFromStandard(request.data, request.standard, isCurrent)
                : aggregateRepository.create(request.data, isCurrent)
        },
        onSuccess: async (created, input) => {
            if (!isCurrent()) return
            await client.invalidateQueries({queryKey: queryKeys.equipment.units})
            if (isCurrent() && input.standard) void checkCopy(created.id, undefined, isCurrent)
        },
        onError: async (error) => {
            if (!isCurrent()) return
            toast.error(error.message)
            if (error instanceof StaleStandardError)
                await client.invalidateQueries({queryKey: queryKeys.etalons})
            if (error instanceof AggregateNameError)
                form.setError('name', {type: 'server', message: error.message})
            if (error instanceof AggregateUnitIdError)
                form.setError('unitid', {type: 'server', message: error.message})
            if (error instanceof CreatedAggregateUnconfirmedError)
                await client.invalidateQueries({queryKey: queryKeys.equipment.units})
        },
    })
    const busy = save.isPending || loading
    const blocked =
        busy || catalog.isPending || save.error instanceof CreatedAggregateUnconfirmedError
    async function choose(standard: EtalonSummary | null) {
        if (busy) return
        setLoading(true)
        try {
            const next = standard ? await etalonApi.get(standard.etalonId) : null
            if (!isCurrent()) return
            if (next && next.revision !== standard?.revision) throw new StaleStandardError()
            form.reset(creationPreset(form.getValues(), card, next, standard))
            setCard(next)
        } catch (error) {
            if (!isCurrent()) return
            toast.error(
                error instanceof StaleStandardError
                    ? error.message
                    : 'Не удалось загрузить свойства эталона.',
            )
            await client.invalidateQueries({queryKey: queryKeys.etalons})
        } finally {
            setLoading(false)
        }
    }
    const submit = form.handleSubmit((values) => {
        if (blocked || !isCurrent()) return
        save.mutate(values, {
            onSuccess: (created) => {
                if (!isCurrent()) return
                close()
                onCreated?.(created.id)
            },
        })
    })
    return {
        form,
        catalog,
        card,
        choose,
        busy,
        blocked,
        submit,
        error:
            save.error instanceof AggregateUnitIdError || save.error instanceof AggregateNameError
                ? null
                : save.error,
    }
}
