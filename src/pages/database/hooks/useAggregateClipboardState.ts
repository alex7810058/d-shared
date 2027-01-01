import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {useLocation, useNavigate} from 'react-router'
import {toast} from 'sonner'

import {etalonNodeId, invalidateEtalons} from '@/entities/etalon'
import type {TreeDestination} from '@/features/equipment-tree'
import {queryKeys, ApiResponseError} from '@/shared/api'
import {databaseAggregateUrl, databaseStandardUrl} from '@/shared/config/routes'

import {
    AggregateCopyUnconfirmedError,
    loadAggregateCopySource,
    pasteAggregate,
} from '../api/aggregate-copy-api'
import {AggregateCopySourceError} from '../api/aggregate-copy-errors'
import {checkCopy} from '../api/check-copy'
import {
    createFromStandard,
    CreatedAggregateUnconfirmedError,
    StaleStandardError,
} from '../api/create-from-standard'
import {pasteBlock, type BlockSource} from '../api/paste-block'
import {pasteStandard, type CopySource, StandardCopyUnconfirmedError} from '../api/paste-standard'
import {AggregateReloadRequiredError} from '../api/save-errors'
import {useAggregateEditorActivity} from '../model/editor-activity'
import {useCopySession} from './useCopySession'

async function insert({
    source,
    target,
    isCurrent,
}: {
    source: CopySource
    target: TreeDestination
    isCurrent: () => boolean
}): Promise<{id: number; revision?: number}> {
    if (!isCurrent()) throw Error('Сессия завершена.')
    if (target.kind === 'standard')
        return pasteStandard(source, target.parentCategoryId, target.afterEtalonId, isCurrent)
    const {placementId, afterUnitId} = target
    return 'etalonId' in source
        ? createFromStandard({placement_id: placementId, afterUnitId}, source, isCurrent)
        : pasteAggregate(source, placementId, afterUnitId, isCurrent)
}

/** Хранит общую версию источника до следующего копирования, конфликта или потери ответа. */
export function useAggregateClipboardState() {
    const {sessionId, isCurrent} = useCopySession()
    const [entry, setSource] = useState<{
        sessionId: symbol | null
        source: CopySource | BlockSource
    } | null>(null)
    const source = entry?.sessionId === sessionId ? entry.source : null
    const [busy, setBusy] = useState(false)
    const inFlight = useRef(false)
    const activity = useAggregateEditorActivity()
    const client = useQueryClient()
    const navigate = useNavigate()
    const location = useLocation()
    const current = useRef({location, protected: activity.protected})
    useLayoutEffect(() => {
        current.current = {location, protected: activity.protected}
    }, [location, activity.protected])
    const mutation = useMutation({
        retry: false,
        mutationKey: queryKeys.database.createAggregate,
        mutationFn: insert,
    })
    const blockMutation = useMutation({
        mutationKey: queryKeys.database.updateAggregate,
        retry: false,
        mutationFn: ({
            source,
            id,
            isCurrent,
        }: {
            source: BlockSource
            id: number
            isCurrent: () => boolean
        }) => pasteBlock(source, id, isCurrent),
    })
    async function run(action: () => Promise<void>) {
        if (inFlight.current || activity.protected || !isCurrent()) return
        inFlight.current = true
        setBusy(true)
        try {
            await action()
        } catch (error) {
            if (!isCurrent()) return
            if (error instanceof AggregateCopySourceError || error instanceof StaleStandardError)
                setSource(null)
            if (error instanceof StaleStandardError) await invalidateEtalons(client)
            if (
                error instanceof AggregateCopyUnconfirmedError ||
                error instanceof CreatedAggregateUnconfirmedError
            ) {
                setSource(null)
                await client.invalidateQueries({queryKey: queryKeys.equipment.units})
            }
            if (error instanceof StandardCopyUnconfirmedError) {
                setSource(null)
                await invalidateEtalons(client)
            }
            const known =
                error instanceof Error &&
                !(error instanceof ApiResponseError) &&
                error.name === 'Error' &&
                /[А-Яа-я]/.test(error.message)
            toast.error(known ? error.message : 'Не удалось выполнить копирование.', {
                id: 'aggregate-clipboard',
            })
        } finally {
            inFlight.current = false
            setBusy(false)
        }
    }
    return {
        busy: busy || activity.protected,
        hasSource: source !== null && !('blockId' in source),
        hasBlock: !!source && 'blockId' in source,
        copyBlock: (unitId: number, blockId: string) => {
            if (!inFlight.current && !activity.protected && isCurrent())
                setSource({sessionId, source: {unitId, blockId}})
        },
        copy: (id: number, revision?: number) =>
            run(async () => {
                setSource(null)
                const copied =
                    revision === undefined
                        ? await loadAggregateCopySource(id)
                        : {etalonId: id, revision}
                if (isCurrent()) setSource({sessionId, source: copied})
            }),
        paste: (target: TreeDestination) =>
            run(async () => {
                if (!source) return
                if ('blockId' in source) {
                    if (target.kind !== 'unit' || !target.afterUnitId) return
                    const id = target.afterUnitId
                    try {
                        const rows = await blockMutation.mutateAsync({source, id, isCurrent})
                        if (!isCurrent()) return
                        await client.cancelQueries({queryKey: queryKeys.equipment.units})
                        if (!isCurrent()) return
                        client.setQueryData<unknown[]>(queryKeys.equipment.units, (previous) =>
                            previous?.map((row) =>
                                row && typeof row === 'object' && 'id' in row && row.id === id
                                    ? (rows[0] ?? row)
                                    : row,
                            ),
                        )
                    } catch (error) {
                        if (!(error instanceof AggregateReloadRequiredError)) throw error
                        if (isCurrent()) {
                            setSource(null)
                            toast.error(error.message)
                        }
                    }
                    if (!isCurrent()) return
                    const {database, home, equipment} = queryKeys
                    await Promise.all(
                        [database.aggregate(id), equipment.units].map((queryKey) =>
                            client.invalidateQueries({queryKey}),
                        ),
                    )
                    await Promise.all(
                        [
                            home.aggregateScheme(id),
                            home.concreteConfiguration(id),
                            home.bearingHarmonicsConfiguration(id),
                        ].map((queryKey) => client.invalidateQueries({queryKey})),
                    )
                    return
                }
                const created = await mutation.mutateAsync({source, target, isCurrent})
                if (!isCurrent()) return
                const {revision} = created
                if (revision !== undefined) await invalidateEtalons(client)
                else await client.invalidateQueries({queryKey: queryKeys.equipment.units})
                if (!isCurrent()) return
                if (!current.current.protected && current.current.location.key === location.key)
                    void navigate(
                        revision === undefined
                            ? databaseAggregateUrl(created.id, location.search)
                            : databaseStandardUrl(etalonNodeId(created.id), location.search),
                    )
                await checkCopy(created.id, revision, isCurrent)
            }),
    }
}
