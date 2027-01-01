import {useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {useLocation, useNavigation, useSearchParams} from 'react-router'

import {getDiagnosticRoute, saveDiagnosticRoute} from '@/entities/route'
import {useSessionStore} from '@/entities/session'
import {useEquipmentSelection} from '@/features/equipment-tree'
import {queryKeys} from '@/shared/api'
import {paths} from '@/shared/config/routes'
import {readWorkspacePosition} from '@/shared/lib/workspace-position'

import {routesRepository} from '../api/routes-repository'
import {
    readRouteTreeView,
    readSavedRoutePosition,
    rememberRouteTreeView,
    rememberSavedRoutePosition,
} from '../model/tree-view'
import type {MeasureRoute} from '../model/types'
import {creationTemplate} from '../utils/creation-template'
import {analyzerRouteFamily} from '../utils/route-legacy-actions'
import {
    readMeasureRouteSelection,
    readMeasureRouteTypeSelection,
    saveMeasureRouteSelection,
    saveMeasureRouteTypeSelection,
} from '../utils/route-selection'
import {urlId} from '../utils/utils'
import {useCalculationMeasurement} from './useCalculationMeasurement'
import {useManualRouteCreation} from './useManualRouteCreation'
import {useRouteAnalyzer} from './useRouteAnalyzer'
import {useRouteNavigation} from './useRouteProtection'

/** Загружает контекст редактора, не смешивая назначение маршрута с его вариантом. */
export function useRoutes() {
    const [params, setParams] = useSearchParams()
    const queryClient = useQueryClient()
    const navigation = useNavigation()
    const location = useLocation()
    const routeNavigation = useRouteNavigation()
    // Подтверждённый переход по истории может ждать события popstate при idle-навигации.
    const leaving = navigation.state !== 'idle' || routeNavigation.blocker.state !== 'unblocked'
    const tree = useEquipmentSelection()
    const userId = useSessionStore((state) => state.user?.id)
    const sessionId = useSessionStore((state) => state.sessionId)
    const id = urlId(/^unit:([1-9]\d*)$/.exec(params.get('node') ?? '')?.[1] ?? null)
    const uid = tree.tab === 'aggregates' && id !== null && id > 0 ? id : null
    const diagnostic = params.get('purpose') === 'diagnostic'
    const creating = !diagnostic && params.get('action') === 'create'
    const obsoleteCreationFamily = creating && params.has('createFamily')
    useEffect(() => {
        if (!obsoleteCreationFamily) return
        setParams(
            (current) => {
                const next = new URLSearchParams(current)
                next.delete('createFamily')
                return next
            },
            {replace: true},
        )
    }, [obsoleteCreationFamily, setParams])
    const [configurationUid] = useState(() => {
        if (userId === undefined || uid === null) return
        const previous = readWorkspacePosition(userId)
        if (!previous) return
        const position = new URL(previous, 'https://workspace.invalid')
        if (
            position.pathname === paths.database &&
            position.searchParams.get('node') === `unit:${uid}`
        )
            return uid
    })
    const routes = useQuery({
        queryKey: queryKeys.routesEditor.list(uid, diagnostic),
        queryFn: () =>
            diagnostic ? routesRepository.getDiagnostics(uid!) : routesRepository.getRoutes(uid!),
        enabled: uid !== null,
        retry: false,
    })
    const types = useQuery({
        queryKey: queryKeys.routesEditor.types,
        queryFn: () => routesRepository.getTypes(),
        retry: false,
    })
    const channels = useQuery({
        queryKey: queryKeys.routesEditor.channels(uid),
        queryFn: () => routesRepository.getChannels(uid!),
        enabled: uid !== null && !diagnostic,
        retry: false,
    })
    const selectedId = urlId(params.get('route'))
    const mainTypes = types.data?.filter((type) => creationTemplate(type.name) === 'standard') ?? []
    const requestedTypeId =
        urlId(params.get('createType')) ??
        routes.data?.find((route) => route.id === selectedId)?.routeTypeId ??
        mainTypes[0]?.id
    const {analyzer, registered: registeredAnalyzer} = useRouteAnalyzer()
    const manualCreation = useManualRouteCreation({
        uid,
        diagnostic,
        creating,
        selectedId,
        setParams,
        analyzer,
    })
    const savedPosition =
        !diagnostic && !creating && sessionId
            ? readSavedRoutePosition(sessionId, location.key)
            : undefined
    const restoredPosition = savedPosition?.uid === uid ? savedPosition : undefined
    const previousContext = useRef({uid, selectedId})
    useEffect(() => {
        const previous = previousContext.current
        previousContext.current = {uid, selectedId}
        if (previous.uid === uid || previous.selectedId !== selectedId) return
        setParams(
            (current) => {
                const next = new URLSearchParams(current)
                next.delete('route')
                next.delete('function')
                next.delete('action')
                next.delete('createType')
                next.delete('createFamily')
                return next
            },
            {replace: true},
        )
    }, [uid, selectedId, setParams])
    const mainRoutes =
        routes.data?.filter((route) => mainTypes.some((type) => type.id === route.routeTypeId)) ??
        []
    const automatic = !diagnostic && !creating && selectedId === null
    const rememberedTypeId =
        automatic && uid !== null && userId !== undefined
            ? readMeasureRouteTypeSelection(userId, uid)
            : null
    const restoreType =
        rememberedTypeId !== null &&
        types.isSuccess &&
        routes.isSuccess &&
        types.data.some((type) => type.id === rememberedTypeId)
    useEffect(() => {
        if (!restoreType || leaving) return
        const saved = routes.data?.find((entry) => entry.routeTypeId === rememberedTypeId)
        setParams(
            (current) => {
                const next = new URLSearchParams(current)
                if (saved) next.set('route', String(saved.id))
                else {
                    next.set('action', 'create')
                    next.set('createType', String(rememberedTypeId))
                }
                return next
            },
            {replace: true},
        )
    }, [restoreType, leaving, rememberedTypeId, routes.data, setParams])
    useEffect(() => {
        if (!creating || uid === null || userId === undefined || !requestedTypeId) return
        saveMeasureRouteTypeSelection(userId, uid, requestedTypeId)
    }, [creating, uid, userId, requestedTypeId])
    const rememberedId =
        automatic && uid !== null && userId !== undefined
            ? readMeasureRouteSelection(userId, uid)
            : null
    const remembered = routes.data?.find((route) => route.id === rememberedId)
    const calculation = useCalculationMeasurement({
        uid,
        enabled: diagnostic,
        rememberedId:
            diagnostic && uid !== null && userId !== undefined
                ? readMeasureRouteSelection(userId, uid)
                : null,
        analyzerFamily: analyzerRouteFamily(
            analyzer?.family ?? analyzer?.deviceType ?? analyzer?.model,
        ),
        routes: routes.data,
        selectedId,
        types: types.data,
    })
    const measurementId = diagnostic ? calculation.measurementId : null
    const linkedDiagnostics = calculation.linked
    const requestedRoutes =
        routes.data?.filter((route) => route.routeTypeId === requestedTypeId) ?? []
    const candidate = creating
        ? (requestedRoutes.find((route) => route.id === selectedId) ??
          (requestedRoutes.length === 1 ? requestedRoutes[0] : undefined))
        : (routes.data?.find((route) => route.id === (restoredPosition?.routeId ?? selectedId)) ??
          manualCreation.route ??
          (automatic && !restoreType
              ? (remembered ?? (mainRoutes.length === 1 ? mainRoutes[0] : undefined))
              : selectedId === null && diagnostic
                ? (linkedDiagnostics?.find((route) => route.id === getDiagnosticRoute(uid!)) ??
                  linkedDiagnostics?.[0] ??
                  (routes.isSuccess && types.isSuccess ? calculation.onlyReadable : undefined))
                : undefined))
    const contextKey = [uid, diagnostic, params.get('route'), creating ? requestedTypeId : ''].join(
        '|',
    )
    const [last, setLast] = useState({key: contextKey, route: candidate})
    const sameContext =
        last.key === contextKey ||
        (last.key === [uid, diagnostic, null, ''].join('|') && last.route?.id === selectedId)
    const obsoletePreview = last.route?.id === -1 && !manualCreation.route
    if (last.key !== contextKey || (candidate && candidate !== last.route) || obsoletePreview)
        setLast({
            key: contextKey,
            route: candidate ?? (sameContext && !obsoletePreview ? last.route : undefined),
        })
    const route = candidate ?? (sameContext && !obsoletePreview ? last.route : undefined)
    const restoredTree =
        sessionId && route && route.id > 0 && uid === configurationUid
            ? readRouteTreeView(sessionId, route.uid, route.id, diagnostic)
            : undefined
    const explicitFunction = urlId(params.get('function'))
    const restoredFunction =
        restoredTree &&
        selectedId === null &&
        route?.items.some((item) => item.id === restoredTree.functionId)
            ? restoredTree.functionId
            : null
    const returned = !!restoredPosition && candidate?.id === restoredPosition.routeId
    const functionId = returned
        ? restoredPosition.functionId
        : (explicitFunction ?? restoredFunction)
    useEffect(() => {
        if (uid === null || !candidate || candidate.id !== selectedId || candidate.id < 1) return
        if (diagnostic) saveDiagnosticRoute(uid, candidate.id)
        else if (userId !== undefined) saveMeasureRouteSelection(userId, uid, candidate.id)
    }, [candidate, diagnostic, selectedId, uid, userId])
    const unavailable = routes.isSuccess && !!route && route.id > 0 && !candidate
    useEffect(() => {
        if (
            leaving ||
            creating ||
            !candidate ||
            (!returned && selectedId !== null && selectedId !== -1) ||
            (selectedId === candidate.id && functionId === explicitFunction)
        )
            return
        setParams(
            (current) => {
                const next = new URLSearchParams(current)
                next.set('route', String(candidate.id))
                if (functionId !== null) next.set('function', String(functionId))
                else next.delete('function')
                return next
            },
            {replace: true},
        )
    }, [
        leaving,
        creating,
        selectedId,
        candidate,
        setParams,
        returned,
        functionId,
        explicitFunction,
    ])
    function select(key: 'route' | 'function' | 'purpose', value: string) {
        setParams((current) => {
            const next = new URLSearchParams(current)
            if (value) next.set(key, value)
            else next.delete(key)
            if (key === 'purpose') next.delete('route')
            if (key === 'route' || key === 'purpose') {
                next.delete('action')
                next.delete('createType')
                next.delete('createFamily')
            }
            if (key !== 'function') next.delete('function')
            return next
        })
    }
    function openLinkedMeasurement(routeId: number) {
        const lastRoute =
            uid !== null && userId !== undefined ? readMeasureRouteSelection(userId, uid) : null
        const lastType =
            uid !== null && userId !== undefined ? readMeasureRouteTypeSelection(userId, uid) : null
        setParams((current) => {
            const next = new URLSearchParams(current)
            next.delete('purpose')
            next.delete('function')
            next.delete('action')
            next.delete('createType')
            next.delete('createFamily')
            if (lastType !== null) next.delete('route')
            else next.set('route', String(lastRoute ?? routeId))
            return next
        })
    }
    return {
        uid,
        sessionId,
        routeNavigation,
        registeredAnalyzer,
        openManualCreation: manualCreation.open,
        manualCreationProtection: manualCreation.protection,
        restoredTree,
        revealFunction:
            returned ||
            (explicitFunction !== null && explicitFunction !== restoredTree?.functionId),
        selectedName: tree.selected?.name ?? (uid === null ? undefined : `Агрегат №${uid}`),
        selectedPath: tree.selectedPath,
        diagnostic,
        measurementId,
        calculationSourceMessage: calculation.sourceMessage,
        calculationSourcePending: calculation.sourcePending || types.isPending,
        calculationSourceError: calculation.sourceError || types.isError,
        retryCalculationSource: () => {
            if (calculation.sourceError) void calculation.retrySource()
            if (types.isError) void types.refetch()
        },
        calculationReadOnly: calculation.readOnly(route),
        calculationSourceFamilyFor: calculation.sourceFamilyFor,
        calculationRoutes: calculation.options,
        routes,
        types,
        creationTypeId: creating ? requestedTypeId : route?.routeTypeId,
        emptyContext:
            !diagnostic &&
            uid !== null &&
            routes.isSuccess &&
            types.isSuccess &&
            !route &&
            (creating
                ? requestedRoutes.length === 0
                : mainTypes.length === 1 &&
                  mainRoutes.length === 0 &&
                  (selectedId === null || (selectedId === -1 && !routes.data?.length))),
        channels,
        mainRoutes,
        mainTypeIssue:
            types.isSuccess && mainTypes.length !== 1
                ? 'Не удалось однозначно определить основной маршрут по справочнику. Генерация не запущена.'
                : '',
        route,
        unavailable,
        selectedId,
        functionId,
        select,
        openLinkedMeasurement,
        acceptSaved: (saved: MeasureRoute, functionId: number | null, preserveLocation = false) => {
            if (!sessionId || useSessionStore.getState().sessionId !== sessionId) return false
            if (userId !== undefined) saveMeasureRouteSelection(userId, saved.uid, saved.id)
            if (route) {
                const view = readRouteTreeView(sessionId, route.uid, route.id, diagnostic)
                if (view) rememberRouteTreeView(sessionId, {...view, routeId: saved.id, functionId})
            }
            rememberSavedRoutePosition(sessionId, location.key, {
                uid: saved.uid,
                routeId: saved.id,
                functionId,
            })
            queryClient.setQueryData<MeasureRoute[]>(
                queryKeys.routesEditor.list(saved.uid, false),
                (rows) => [...(rows ?? []).filter((row) => row.id !== saved.id), saved],
            )
            if (preserveLocation) return true
            setParams(
                (current) => {
                    const next = new URLSearchParams(current)
                    next.set('route', String(saved.id))
                    if (functionId !== null) next.set('function', String(functionId))
                    else next.delete('function')
                    return next
                },
                {replace: true},
            )
            return true
        },
        acceptDeleted: async (deleted: MeasureRoute) => {
            if (!sessionId || useSessionStore.getState().sessionId !== sessionId) return
            const key = queryKeys.routesEditor.list(deleted.uid, false)
            // Ответ начатого до удаления чтения не должен вернуть удалённый маршрут в список.
            await queryClient.cancelQueries({queryKey: key, exact: true}, {revert: false})
            if (useSessionStore.getState().sessionId !== sessionId) return
            const remaining = queryClient.setQueryData<MeasureRoute[]>(key, (rows) =>
                rows?.filter((row) => row.id !== deleted.id),
            )
            const siblings = remaining?.filter(
                ({routeTypeId}) => routeTypeId === deleted.routeTypeId,
            )
            setParams(
                (current) => {
                    const next = new URLSearchParams(current)
                    if (next.get('route') !== String(deleted.id)) return next
                    next.delete('function')
                    next.delete('createFamily')
                    if (siblings?.length === 1) {
                        next.set('route', String(siblings[0]!.id))
                        next.delete('action')
                        next.delete('createType')
                    } else {
                        next.delete('route')
                        next.set('action', 'create')
                        next.set('createType', String(deleted.routeTypeId))
                    }
                    return next
                },
                {replace: true},
            )
        },
        create: (preset?: {typeId?: number}) =>
            setParams((current) => {
                const next = new URLSearchParams(current)
                next.set('action', 'create')
                if (preset?.typeId) next.set('createType', String(preset.typeId))
                else next.delete('createType')
                next.delete('createFamily')
                return next
            }),
        closeCreation: (routeId?: number) =>
            setParams((current) => {
                const next = new URLSearchParams(current)
                next.delete('action')
                next.delete('createType')
                next.delete('createFamily')
                next.delete('function')
                if (routeId) next.set('route', String(routeId))
                return next
            }),
    }
}

export type RoutesPageModel = ReturnType<typeof useRoutes>
