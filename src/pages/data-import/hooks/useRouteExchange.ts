import {zodResolver} from '@hookform/resolvers/zod'
import {useIsMutating, useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import type {z} from 'zod'

import {useSessionStore} from '@/entities/session'
import {queryKeys, RequestContextChangedError} from '@/shared/api'

import {routeExchangeRepository} from '../api/route-exchange-repository'
import {channelModeSchema} from '../api/route-exchange-schemas'
import {std500ModelExchange} from '../api/std500-model-exchange'
import type {
    ExchangeTarget,
    RouteInventoryResult,
    RouteUploadResult,
    RouteTaskPreview,
} from '../model/route-exchange'
import type {RouteTaskRouteEntry} from '../model/types'
import {getStd3300DeletionRoutes, getStdRouteSelections, isSupportedFamily} from '../utils/utils'
import type {DataImportPageModel} from './useDataImport'
import type {RouteTaskModel} from './useRouteTask'
import {useStd3300RouteDelete} from './useStd3300RouteDelete'
import {waitForStdUsbDiscovery} from './useStdUsbDiscovery'

type ExchangeView = {
    context: object
    stage: 'preparing' | 'writing' | 'reading' | 'checking' | 'done'
    upload?: RouteUploadResult
    inventory?: RouteInventoryResult
    preview?: RouteTaskPreview
    error?: string
}
const exchangeFilter = {mutationKey: queryKeys.dataImport.exchange, exact: true}
const receptionFilter = {mutationKey: queryKeys.dataImport.acquire, exact: true}

/** Связывает явные команды прибора с неизменной подготовкой и запрещает опасный повтор. */
export function useRouteExchange(model: DataImportPageModel, task: RouteTaskModel) {
    const client = useQueryClient()
    const family = isSupportedFamily(model.family) ? model.family : null
    const deviceKey = family ? model.device?.deviceKey : null
    const target: ExchangeTarget | null = family && deviceKey ? {family, deviceKey} : null
    const capabilities = useQuery({
        queryKey: queryKeys.dataImport.exchangeCapabilities(family),
        queryFn: () => {
            if (!family) throw new Error('Выберите семейство анализатора')
            return routeExchangeRepository.getCapabilities(family)
        },
        enabled:
            !!family && (model.mode === 'routes' || family === 'STD500' || family === 'STD3300'),
        retry: false,
    })
    const uploadSupported =
        capabilities.data?.productionUploadPrepareExecuteSupported === true &&
        (family !== 'STD500' || capabilities.data?.modelOnlyWorkflowSupported === true)
    const compositionSupported = capabilities.data?.routeTaskCompositionSupported === true
    const channelModeSupported =
        family === 'STD3300' &&
        uploadSupported &&
        compositionSupported &&
        capabilities.data?.routeTaskChannelModeSupported === true
    const channelForm = useForm<z.infer<typeof channelModeSchema>>({
        defaultValues: {usedChannels: 1},
        resolver: zodResolver(channelModeSchema),
    })
    const usedChannels = useWatch({control: channelForm.control, name: 'usedChannels'})
    const legacyUpload = family === 'STD3300' && uploadSupported && !compositionSupported
    const routeEntries = task.entries.filter(
        (entry): entry is typeof entry & RouteTaskRouteEntry => entry.kind !== 'contour',
    )
    const legacyRoute = legacyUpload && routeEntries.length === 1 ? routeEntries[0] : undefined
    const lockKey = queryKeys.dataImport.writeLock(family, family === 'STD500' ? null : deviceKey)
    const lock = useQuery<RouteUploadResult | null>({
        queryKey: lockKey,
        queryFn: () => null,
        initialData: null,
        enabled: false,
        gcTime: Infinity,
    })
    const busy = useIsMutating(exchangeFilter) + useIsMutating(receptionFilter) > 0
    const mutation = useMutation({
        mutationKey: exchangeFilter.mutationKey,
        mutationFn: (operation: () => Promise<void>) => operation(),
        retry: false,
        gcTime: 0,
    })
    const taskInput = {
        routeName: task.name.trim(),
        selections: getStdRouteSelections(routeEntries),
        ...(channelModeSupported ? {usedChannels} : {}),
    }
    const legacyName = legacyRoute?.routeName
    const legacyNameMatches =
        !legacyName ||
        !task.nameEdited ||
        !taskInput.routeName ||
        taskInput.routeName === legacyName
    const contextKey = JSON.stringify([
        family,
        deviceKey,
        model.mode,
        family === 'STD500'
            ? [task.selected?.uid, task.selected?.measureRouteId, taskInput.routeName]
            : [
                  taskInput,
                  uploadSupported,
                  compositionSupported,
                  capabilities.isError,
                  legacyName,
                  legacyNameMatches,
              ],
    ])
    const sessionId = useSessionStore((state) => state.sessionId)
    const context = useMemo(() => ({key: contextKey, sessionId}), [contextKey, sessionId])
    const serial = useRef(0)
    const [view, setView] = useState<ExchangeView | null>(null)
    useLayoutEffect(
        () => () => {
            serial.current += 1
        },
        [context],
    )
    const current = view?.context === context ? view : null
    const model500 = family === 'STD500' && !!model.device
    const singleRoute = model500 && task.entries.length === 1 ? task.selected : null
    const inventorySupported =
        family !== 'STD500' && capabilities.data?.routeInventorySupported === true
    const deleteSupported =
        family === 'STD3300' &&
        inventorySupported &&
        !capabilities.isError &&
        capabilities.data?.normalRouteDeletePrepareExecuteSupported === true
    const deleteRoutes = useStd3300RouteDelete(
        deleteSupported && model.mode === 'routes' ? (deviceKey ?? null) : null,
    )
    const canRead = !busy && !capabilities.isError && !!target && inventorySupported
    const taskReady = model500
        ? !!singleRoute && !!taskInput.routeName
        : legacyUpload
          ? !!legacyName && legacyNameMatches
          : !!taskInput.routeName && !!taskInput.selections.length
    const canPreview =
        family === 'STD500' &&
        taskReady &&
        !busy &&
        capabilities.data?.modelOnlyWorkflowSupported === true &&
        !capabilities.isError
    const canSend =
        (model500 || target?.family === 'STD3300') &&
        taskReady &&
        !busy &&
        !lock.data &&
        uploadSupported &&
        !capabilities.isError

    async function run(kind: 'upload' | 'inventory' | 'preview') {
        if (
            (kind === 'preview' ? !canPreview : kind === 'upload' ? !canSend : !canRead) ||
            client.isMutating(exchangeFilter) ||
            client.isMutating(receptionFilter)
        )
            return
        const requestId = ++serial.current
        const stage = kind === 'upload' ? 'preparing' : kind === 'preview' ? 'checking' : 'reading'
        setView({context, stage})
        await mutation.mutateAsync(async () => {
            let executionStarted = false
            try {
                if (model500) {
                    await waitForStdUsbDiscovery(client, 'СТД-500')
                    if (serial.current !== requestId) return
                }
                if (kind === 'preview') {
                    if (!singleRoute) return
                    const prepared = await std500ModelExchange.prepare({
                        uid: singleRoute.uid,
                        measureRouteId: singleRoute.measureRouteId,
                        routeName: taskInput.routeName,
                    })
                    const preview = {
                        selectedRouteCount: 1,
                        physicalPointCount: prepared.physicalPointCount,
                    }
                    if (serial.current === requestId) setView({context, stage: 'done', preview})
                    return
                }
                if (kind === 'inventory') {
                    if (!target) return
                    const inventory = await routeExchangeRepository.readInventory(target)
                    if (serial.current === requestId) setView({context, stage: 'done', inventory})
                    return
                }
                if (model500 && singleRoute) {
                    const prepared = await std500ModelExchange.prepare({
                        uid: singleRoute.uid,
                        measureRouteId: singleRoute.measureRouteId,
                        routeName: taskInput.routeName,
                    })
                    if (serial.current !== requestId) return
                    setView({context, stage: 'writing'})
                    executionStarted = true
                    client.setQueryData(lockKey, {
                        state: 'uncertain',
                        message: 'Запись начата; дождитесь подтверждения результата.',
                        reasons: [],
                        writeLocked: true,
                    })
                    const upload = await std500ModelExchange.execute(prepared)
                    client.setQueryData(lockKey, upload.writeLocked ? upload : null)
                    if (upload.state === 'ready' || upload.state === 'partial')
                        void client.invalidateQueries({queryKey: queryKeys.dataImport.bindingsRoot})
                    if (serial.current === requestId) setView({context, stage: 'done', upload})
                    return
                }
                if (target?.family !== 'STD3300') return
                const prepared = await routeExchangeRepository.prepare(
                    legacyRoute
                        ? {
                              ...target,
                              family: 'STD3300',
                              uid: legacyRoute.uid,
                              measureRouteId: legacyRoute.measureRouteId,
                              savedRouteName: legacyRoute.routeName,
                          }
                        : {...target, family: 'STD3300', ...taskInput},
                )
                if (serial.current !== requestId) return
                setView({context, stage: 'writing'})
                executionStarted = true
                const pending: RouteUploadResult = {
                    state: 'uncertain',
                    message: 'Запись начата; дождитесь подтверждения результата.',
                    reasons: [],
                    writeLocked: true,
                }
                client.setQueryData(lockKey, pending)
                const upload = await routeExchangeRepository.execute(
                    prepared,
                    () => serial.current === requestId,
                )
                client.setQueryData(lockKey, upload.writeLocked ? upload : null)
                if (upload.state === 'ready' || upload.state === 'partial')
                    void client.invalidateQueries({queryKey: queryKeys.dataImport.bindingsRoot})
                if (serial.current === requestId) setView({context, stage: 'done', upload})
            } catch (error) {
                if (error instanceof RequestContextChangedError) {
                    if (executionStarted) client.setQueryData(lockKey, null)
                    return
                }
                const upload: RouteUploadResult | undefined = executionStarted
                    ? {
                          state: 'uncertain',
                          message:
                              'Результат записи не определён. Повторная передача заблокирована до проверки состояния прибора.',
                          reasons: [],
                          writeLocked: true,
                      }
                    : undefined
                if (upload) client.setQueryData(lockKey, upload)
                if (serial.current === requestId)
                    setView({
                        context,
                        stage: 'done',
                        upload,
                        error: upload
                            ? undefined
                            : error instanceof Error
                              ? error.message
                              : 'Не удалось выполнить команду прибора',
                    })
            }
        })
    }

    return {
        canSend,
        canRead,
        canPreview,
        busy,
        stage: current?.stage,
        upload: current?.upload ?? (!busy ? lock.data : null),
        inventory: current?.inventory,
        preview: current?.preview,
        error: current?.error,
        capabilitiesLoading: !!family && capabilities.isPending,
        capabilitiesError: capabilities.isError,
        receptionPacketSupported: capabilities.data?.receptionPacketSupported === true,
        receptionArchiveReplacementSupported:
            capabilities.data?.receptionArchiveReplacementSupported === true,
        stagedReceptionSupported:
            !capabilities.isError && capabilities.data?.stagedReceptionSupported === true,
        std500InteractiveReceptionSupported:
            !capabilities.isError && capabilities.data?.interactiveReceptionSupported === true,
        uploadSupported,
        channelModeSupported,
        usedChannels,
        setUsedChannels(value: typeof usedChannels) {
            channelForm.setValue('usedChannels', value, {shouldValidate: true})
        },
        legacyUploadNotice: legacyUpload
            ? task.entries.length > 1
                ? 'Для передачи нескольких маршрутов обновите сервер.'
                : legacyName
                  ? `Старый сервер использует название «${legacyName}».${legacyNameMatches ? '' : ' Очистите поле названия или укажите сохранённое название.'}`
                  : 'Старый сервер поддерживает передачу одного маршрута.'
            : null,
        inventorySupported,
        deleteSupported,
        deleteInventoryRoutes(inventory: RouteInventoryResult, numbers: ReadonlySet<number>) {
            if (busy || inventory !== current?.inventory) return
            const routes = getStd3300DeletionRoutes(inventory, numbers)
            if (routes.length) deleteRoutes(routes, () => setView(null))
        },
        retryCapabilities: () => {
            void capabilities.refetch()
        },
        send: () => {
            void run('upload')
        },
        read: () => {
            void run('inventory')
        },
        check: () => {
            void run('preview')
        },
    }
}

export type RouteExchangeModel = ReturnType<typeof useRouteExchange>
