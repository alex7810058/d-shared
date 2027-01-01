import {useQuery} from '@tanstack/react-query'
import {useEffect} from 'react'
import {useSearchParams} from 'react-router'
import {toast} from 'sonner'

import {isEtalonNodeId} from '@/entities/etalon'
import {queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'

import {aggregateDraftApi, AggregateUnavailableError} from '../api/aggregate-draft-api'
import {loadStandardDraft} from '../api/standard-draft'
import {useEtalonEditorRefresh} from '../hooks/useEtalonEditorRefresh'
import {useUnavailableSelection} from '../hooks/useUnavailableSelection'
import {AggregateEditor} from './AggregateEditor'

export function DatabasePage() {
    const [params] = useSearchParams()
    const match = /^unit:([1-9]\d*)$/.exec(params.get('node') ?? '')
    const id = match ? Number(match[1]) : 0
    const enabled = Number.isSafeInteger(id) && id > 0 && params.get('tree') !== 'standards'
    const refresh = useEtalonEditorRefresh(id)
    const awaitingRead = !!refresh.state && refresh.state.status !== 'ready'
    const query = useQuery({
        queryKey: queryKeys.database.aggregate(id),
        staleTime: 0,
        queryFn: () => aggregateDraftApi.read(id),
        select: (rows) => aggregateDraftApi.parse(rows, id),
        enabled: enabled && !awaitingRead,
        retry: false,
    })
    const missing = enabled && query.error instanceof AggregateUnavailableError
    useUnavailableSelection(`unit:${id}`, missing && !query.isFetching)
    useEffect(() => {
        if (enabled && !missing && query.isError && query.data?.id === id) {
            toast.error(
                'Не удалось обновить данные. Правки остались в редакторе. Проверьте подключение и попробуйте войти заново.',
            )
        }
    }, [enabled, missing, id, query.data?.id, query.errorUpdatedAt, query.isError])
    if (params.get('tree') === 'standards')
        return <StandardPage nodeId={params.get('referenceNode') ?? ''} />
    if (!enabled)
        return (
            <div className="p-6">
                <h1 className="text-xl font-semibold">Рабочая база</h1>
                <p className="text-muted-foreground mt-3">
                    Выберите агрегат в дереве оборудования.
                </p>
            </div>
        )
    if (refresh.state?.status === 'read-required')
        return (
            <div className="grid justify-items-start gap-3 p-6">
                <p role="alert">
                    {refresh.state.verify
                        ? 'Исход обновления из эталона пока неизвестен. Повторите контрольное чтение перед открытием редактора.'
                        : 'Не удалось перечитать агрегат после обновления из эталона. Загрузите сохранённые данные, чтобы открыть редактор.'}
                </p>
                <Button onClick={() => void refresh.refresh()}>Перечитать агрегат</Button>
            </div>
        )
    if (awaitingRead) return <output className="block p-6">Обновление агрегата…</output>
    if (query.isPending || (!query.isFetchedAfterMount && query.isFetching))
        return <output className="block p-6">Загрузка агрегата…</output>
    if (!query.data || query.data.id !== id)
        return (
            <div className="space-y-3 p-6">
                <p role="alert">
                    {missing ? 'Агрегат удалён или недоступен.' : 'Не удалось загрузить агрегат.'}
                </p>
                <Button onClick={() => void query.refetch()}>Повторить загрузку</Button>
            </div>
        )
    return <AggregateEditor key={`${id}:${refresh.state?.revision ?? 0}`} original={query.data} />
}

function StandardPage({nodeId}: {nodeId: string}) {
    const enabled = isEtalonNodeId(nodeId)
    const query = useQuery({
        queryKey: queryKeys.database.standard(nodeId),
        queryFn: () => loadStandardDraft(nodeId),
        staleTime: 0,
        enabled,
        retry: false,
    })
    const missing = enabled && !!query.error?.message.includes('ETALON_NOT_FOUND')
    useUnavailableSelection(nodeId, missing && !query.isFetching)
    if (!enabled) return <p className="p-6">Выберите эталон в дереве.</p>
    if (query.isPending || (!query.isFetchedAfterMount && query.isFetching))
        return <output className="block p-6">Загрузка эталона…</output>
    if (!query.data)
        return (
            <div className="space-y-3 p-6">
                <p role="alert">
                    {missing ? 'Эталон удалён или недоступен.' : 'Не удалось загрузить эталон.'}
                </p>
                <Button onClick={() => void query.refetch()}>Повторить загрузку</Button>
            </div>
        )
    return (
        <AggregateEditor
            key={nodeId}
            original={query.data.draft}
            standard={{nodeId, details: query.data.details, images: query.data.images}}
        />
    )
}
