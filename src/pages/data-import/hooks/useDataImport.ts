import {useQuery} from '@tanstack/react-query'
import {useEffect} from 'react'
import {useSearchParams} from 'react-router'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {getApplicationAnalyzers, useActiveAnalyzer} from '@/features/active-analyzer'
import {useEquipmentSelection} from '@/features/equipment-tree'
import {queryKeys} from '@/shared/api'

import {dataImportRepository} from '../api/data-import-repository'
import {getStdFileReceptionCapabilities} from '../api/std-file-reception'
import {getStd510ReceptionCapabilities} from '../api/std510-file-reception'
import {
    getImportContext,
    getTaskRouteLabel,
    getTaskRouteTypeName,
    isSupportedFamily,
    readImportMode,
    saveImportMode,
} from '../utils/utils'
import {useStd3300Discovery} from './useStd3300Discovery'
import {useStdUsbDiscovery} from './useStdUsbDiscovery'

/** Связывает URL-контекст, дерево оборудования и независимые серверные чтения страницы. */
export function useDataImport() {
    const [params, setParams] = useSearchParams()
    const [activeAnalyzer, setActiveAnalyzer] = useActiveAnalyzer()
    const userId = useSessionStore((state) => state.user?.id)
    const context = getImportContext(params, readImportMode(userId))
    const showingRoutes = context.mode === 'routes'
    const tree = useEquipmentSelection()
    const sourceId = Number(tree.selected?.sourceId)
    const uid =
        tree.tab === 'aggregates' &&
        tree.selected?.kind === 'unit' &&
        Number.isSafeInteger(sourceId) &&
        sourceId > 0
            ? sourceId
            : null
    const requestedDeviceId = params.get('device')
    const preferredDeviceId = requestedDeviceId ?? activeAnalyzer?.id
    const legacyRequest = !!preferredDeviceId && !preferredDeviceId.startsWith('type:')
    const devices = useQuery({
        queryKey: queryKeys.applicationAnalyzers,
        queryFn: getApplicationAnalyzers,
        retry: false,
    })
    const registeredAnalyzer = devices.data?.find((item) => item.id === preferredDeviceId)
    const physicalDevices = useQuery({
        queryKey: queryKeys.analyzerRegistry,
        queryFn: dataImportRepository.getDevices,
        enabled: legacyRequest,
        retry: false,
    })
    const {isError: registryError, refetch: reloadRegistry} = devices
    const analyzerOptions = devices.data ?? []
    useEffect(() => {
        if (!showingRoutes && registryError)
            toast.error('Не удалось загрузить реестр приборов', {
                id: 'analyzer-registry',
                action: {label: 'Повторить', onClick: () => void reloadRegistry()},
            })
    }, [registryError, reloadRegistry, showingRoutes])
    const defaultAnalyzer =
        !showingRoutes && requestedDeviceId !== ''
            ? devices.data?.find((item) => item.family === 'STD500')
            : undefined
    const physicalAnalyzer = legacyRequest
        ? physicalDevices.data?.find((row) => row.id === preferredDeviceId)
        : undefined
    const physicalType = physicalAnalyzer?.family
        ? devices.data?.find((row) => row.family === physicalAnalyzer.family)
        : undefined
    const rememberedAnalyzer = activeAnalyzer?.id === preferredDeviceId ? activeAnalyzer : null
    const availableAnalyzer =
        registeredAnalyzer ??
        (physicalType ? physicalAnalyzer : undefined) ??
        (rememberedAnalyzer ? undefined : defaultAnalyzer) ??
        null
    const selectedAnalyzer = availableAnalyzer ?? rememberedAnalyzer
    const deviceId = selectedAnalyzer?.id ?? preferredDeviceId ?? ''
    useEffect(() => {
        const mode = params.get('mode')
        if (mode === 'routes' || mode === 'receive') return
        const next = new URLSearchParams(params)
        next.set('mode', context.mode)
        setParams(next, {replace: true})
    }, [context.mode, params, setParams])
    const registryConfirmed =
        devices.isSuccess &&
        !devices.isFetching &&
        (!legacyRequest || (physicalDevices.isSuccess && !physicalDevices.isFetching))
    const confirmedAnalyzer =
        registryConfirmed &&
        (isSupportedFamily(availableAnalyzer?.family) || availableAnalyzer?.deviceTypeCode === 22)
            ? availableAnalyzer
            : null
    const std3300Connection = useStd3300Discovery(
        confirmedAnalyzer?.family === 'STD3300' && confirmedAnalyzer === registeredAnalyzer,
    )
    const std500Connection = useStdUsbDiscovery('СТД-500', confirmedAnalyzer?.family === 'STD500')
    const isStd510 = confirmedAnalyzer?.deviceTypeCode === 22
    const std510Connection = useStdUsbDiscovery('СТД-510', isStd510)
    const std510ReceptionCapabilities = useQuery({
        queryKey: queryKeys.dataImport.std510ReceptionCapabilities,
        queryFn: getStd510ReceptionCapabilities,
        enabled: isStd510 && context.mode === 'receive',
        retry: false,
    })
    const stdFileReceptionCapabilities = useQuery({
        queryKey: queryKeys.dataImport.stdFileReceptionCapabilities,
        queryFn: getStdFileReceptionCapabilities,
        enabled:
            context.mode === 'receive' &&
            (confirmedAnalyzer?.family === 'STD500' || confirmedAnalyzer?.family === 'STD3300'),
        retry: false,
    })
    const device =
        confirmedAnalyzer && std3300Connection
            ? {...confirmedAnalyzer, deviceKey: std3300Connection.deviceKey}
            : confirmedAnalyzer
    useEffect(() => {
        if (registryConfirmed) setActiveAnalyzer(selectedAnalyzer)
    }, [registryConfirmed, selectedAnalyzer, setActiveAnalyzer])
    const isFalcon = selectedAnalyzer?.deviceTypeCode === 16
    const family = isFalcon
        ? 'FALCON'
        : device?.deviceTypeCode === 22
          ? 'STD510'
          : (device?.family ?? null)
    const hasRouteReception = family === 'STD500' || family === 'STD510' || isFalcon
    const capabilities = useQuery({
        queryKey: queryKeys.dataImport.capabilities(family),
        queryFn: () => {
            if (!isSupportedFamily(family)) throw new Error('Нет контракта обмена')
            return dataImportRepository.getCapabilities(family)
        },
        enabled: showingRoutes && isSupportedFamily(family) && context.source === 'device',
        retry: false,
    })
    const targetDeviceTypeCode = isFalcon ? 16 : family === 'STD510' ? 22 : undefined
    const routes = useQuery({
        queryKey: queryKeys.dataImport.routes(uid, targetDeviceTypeCode),
        queryFn: () =>
            targetDeviceTypeCode === undefined
                ? dataImportRepository.getRoutes(uid!)
                : dataImportRepository.getRoutes(uid!, targetDeviceTypeCode),
        enabled: showingRoutes && uid !== null,
        retry: false,
    })
    const routeTypes = useQuery({
        queryKey: queryKeys.dataImport.routeTypes,
        queryFn: dataImportRepository.getRouteTypes,
        enabled: showingRoutes,
        retry: false,
    })
    const bindings = useQuery({
        queryKey: queryKeys.dataImport.bindings(family, device?.deviceKey, uid),
        queryFn: () => {
            if (!isSupportedFamily(family) || !device?.deviceKey || uid === null)
                throw new Error('Не выбран контекст обмена')
            return dataImportRepository.getBindings(family, device.deviceKey, uid)
        },
        enabled:
            showingRoutes &&
            isSupportedFamily(family) &&
            !!device?.deviceKey &&
            uid !== null &&
            capabilities.data?.bindings === true &&
            context.source === 'device',
        retry: false,
    })
    const route = routes.data?.find((item) => item.id === context.routeId) ?? null
    const bound = route && bindings.data?.some((item) => item.routeId === route.id)
    const target =
        context.source === 'device' &&
        device?.deviceKey &&
        isSupportedFamily(family) &&
        uid !== null &&
        route &&
        bound &&
        capabilities.data?.acquisition &&
        !devices.isError &&
        !capabilities.isError &&
        !routes.isError &&
        !bindings.isError
            ? {family, deviceKey: device.deviceKey, uid, routeId: route.id}
            : undefined
    const loading =
        devices.isPending ||
        (legacyRequest && physicalDevices.isPending) ||
        (showingRoutes && uid !== null && routes.isPending) ||
        (isSupportedFamily(family) && context.source === 'device' && capabilities.isPending)
    const problems = [
        ...(devices.isError || (legacyRequest && physicalDevices.isError)
            ? ['Реестр приборов недоступен. Проверьте соединение и повторите загрузку.']
            : []),
        ...(capabilities.isError && isSupportedFamily(family) && context.source === 'device'
            ? ['Возможности обмена недоступны. Проверьте соединение и повторите загрузку.']
            : []),
        ...(routes.isError && uid !== null
            ? ['Не удалось загрузить маршруты выбранного агрегата.']
            : []),
        ...(bindings.isError && context.source === 'device'
            ? ['Не удалось проверить привязку маршрута к прибору.']
            : []),
    ]
    let blockedReason = ''
    if (context.source === 'files')
        blockedReason = 'Файловый приём будет доступен после подключения адаптера выбранной модели.'
    else if (!deviceId) blockedReason = 'Выберите анализатор.'
    else if (!registryConfirmed) blockedReason = 'Проверяем реестр приборов…'
    else if (!availableAnalyzer)
        blockedReason = 'Выбранный прибор не найден в реестре. Выберите анализатор заново.'
    else if (!isSupportedFamily(family))
        blockedReason = 'Для этой модели ещё не подключён приём данных.'
    else if (!device?.deviceKey)
        blockedReason =
            availableAnalyzer.deviceTypeCode !== undefined
                ? 'Для обмена выберите подключённый прибор.'
                : 'Выберите конкретный прибор из реестра с идентификатором обмена.'
    else if (uid === null) blockedReason = 'Выберите рабочий агрегат в дереве оборудования.'
    else if (!route) blockedReason = 'Выберите сохранённый маршрут агрегата.'
    else if (capabilities.isPending)
        blockedReason = 'Проверяем возможности обмена и привязку маршрута…'
    else if (!capabilities.data?.acquisition || !capabilities.data.bindings)
        blockedReason = 'Приём по выбранному маршруту недоступен.'
    else if (bindings.isPending) blockedReason = 'Проверяем привязку маршрута…'
    else if (!bound)
        blockedReason =
            'У выбранного маршрута нет привязки к этому прибору. Загрузку данных запустить нельзя.'
    if (problems.length) blockedReason = 'Для приёма восстановите доступ к данным обмена.'

    function update(key: 'device' | 'source' | 'mode' | 'route', value: string) {
        if (key === 'device')
            setActiveAnalyzer(analyzerOptions.find((item) => item.id === value) ?? null)
        if (key === 'mode' && (value === 'receive' || value === 'routes'))
            saveImportMode(userId, value)
        setParams((current) => {
            const next = new URLSearchParams(current)
            if (key === 'mode' && value === 'receive' && next.get('device') === '')
                next.delete('device')
            if (key === 'mode' && value === 'routes' && requestedDeviceId && defaultAnalyzer)
                next.set('device', deviceId)
            if (value || (key === 'device' && !showingRoutes)) next.set(key, value)
            else next.delete(key)
            return next
        })
    }
    function selectTaskRoute(uid: number, routeId: number) {
        setParams((current) => {
            const next = new URLSearchParams(current)
            next.set('node', `unit:${uid}`)
            next.set('route', String(routeId))
            return next
        })
    }
    const contextKey = JSON.stringify([
        context.source,
        context.mode,
        deviceId,
        context.routeId,
        tree.tab,
        uid,
        device?.deviceKey,
        family,
    ])
    return {
        ...context,
        deviceId,
        selectedAnalyzerId: physicalType?.id ?? selectedAnalyzer?.id ?? '',
        selectedAnalyzerName: physicalType?.name ?? selectedAnalyzer?.name,
        device,
        std3300Connection,
        std500Connection,
        std510Connection,
        std510AutomaticUnpackSupported:
            isStd510 && std510ReceptionCapabilities.data?.automaticUnpackSupported === true,
        std510FileReceptionSupported:
            isStd510 && std510ReceptionCapabilities.data?.fileReceptionSupported === true,
        std500FileReceptionSupported: stdFileReceptionCapabilities.data?.std500 === true,
        std3300FileReceptionSupported: stdFileReceptionCapabilities.data?.std3300 === true,
        family,
        hasRouteReception,
        targetDeviceTypeCode,
        devices: analyzerOptions,
        routes: routes.data ?? [],
        routeTypes: routeTypes.data ?? [],
        routeOptions: [
            {value: '', label: 'Выберите маршрут агрегата'},
            ...(routes.data ?? []).map((route) => ({
                value: String(route.id),
                label: [
                    ...(family === 'STD510' || isFalcon ? [route.name] : []),
                    getTaskRouteLabel(route, getTaskRouteTypeName(route, routeTypes.data ?? [])),
                ].join(' · '),
            })),
        ],
        routeTypesError: routeTypes.isError,
        retryRouteTypes: () => {
            void routeTypes.refetch()
        },
        route,
        selectTaskRoute,
        uid,
        target,
        loading,
        problems,
        blockedReason,
        selectedName: tree.selected?.name ?? null,
        routesLoading: uid !== null && routes.isPending,
        routesError: uid !== null && routes.isError,
        registryLoading: devices.isPending,
        registryError,
        registryEmpty: devices.isSuccess && devices.data.length === 0,
        contextKey,
        update,
        refresh: () => {
            void devices.refetch()
            if (legacyRequest) void physicalDevices.refetch()
            if (uid !== null) void routes.refetch()
            if (isSupportedFamily(family) && context.source === 'device')
                void capabilities.refetch()
            if (
                device?.deviceKey &&
                uid !== null &&
                capabilities.data?.bindings &&
                context.source === 'device'
            )
                void bindings.refetch()
        },
    }
}

export type DataImportPageModel = ReturnType<typeof useDataImport>
