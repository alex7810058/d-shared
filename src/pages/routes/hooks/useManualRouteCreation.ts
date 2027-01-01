import {useQueryClient} from '@tanstack/react-query'
import {useEffect, useEffectEvent, useLayoutEffect, useRef, useState} from 'react'
import type {SetURLSearchParams} from 'react-router'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {
    getAnalyzerSelectionRegistry,
    analyzerSelectionQueryKey,
    type ActiveAnalyzer,
    type RegisteredAnalyzer,
} from '@/features/active-analyzer'

import {creationRepository} from '../api/creation-repository'
import {getCreationAggregate} from '../api/creation-source-repository'
import {routesRepository} from '../api/routes-repository'
import type {LegacyCreationContext, ManualCreationProtection} from '../model/legacy-creation'
import type {MeasureRoute} from '../model/types'
import {deriveLegacyCreationContext} from '../utils/legacy-creation'
import {analyzerRouteFamily} from '../utils/route-legacy-actions'
import {emptyStd500Route} from '../utils/standard-preview'
import {fingerprint} from '../utils/utils'

interface ManualCreationSource {
    context: LegacyCreationContext
    route: MeasureRoute
    sessionId: symbol
    token: symbol
}

/** Хранит явно открытый ручной маршрут и проверяет его источники перед записью. */
export function useManualRouteCreation({
    uid,
    diagnostic,
    creating,
    selectedId,
    setParams,
    analyzer,
}: {
    uid: number | null
    diagnostic: boolean
    creating: boolean
    selectedId: number | null
    setParams: SetURLSearchParams
    analyzer: ActiveAnalyzer | null
}) {
    const sessionId = useSessionStore((state) => state.sessionId)
    const queryClient = useQueryClient()
    const [manualCreation, setManualCreation] = useState<ManualCreationSource | null>(null)
    const manualSource = useRef<ManualCreationSource | null>(null)
    const manualVisited = useRef<symbol | null>(null)
    const mounted = useRef(false)
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
            manualSource.current = null
        }
    }, [])
    const live = useRef({uid, sessionId, analyzer, diagnostic, creating, selectedId})
    useLayoutEffect(() => {
        live.current = {uid, sessionId, analyzer, diagnostic, creating, selectedId}
        manualSource.current = manualCreation
    }, [uid, sessionId, analyzer, diagnostic, creating, selectedId, manualCreation])
    function manualIdentityCurrent(source: ManualCreationSource) {
        const current = live.current
        return (
            mounted.current &&
            manualSource.current?.token === source.token &&
            current.uid === source.context.uid &&
            useSessionStore.getState().sessionId === source.sessionId &&
            current.sessionId === source.sessionId &&
            current.analyzer?.id === source.context.analyzerId &&
            current.analyzer.modelId === source.context.modelId &&
            analyzerRouteFamily(
                current.analyzer.family ?? current.analyzer.deviceType ?? current.analyzer.model,
            ) === source.context.family
        )
    }
    function manualCurrent(source: ManualCreationSource) {
        return (
            manualIdentityCurrent(source) &&
            !live.current.diagnostic &&
            !live.current.creating &&
            live.current.selectedId === -1
        )
    }
    const renderSourceMatches =
        manualCreation &&
        manualCreation.context.uid === uid &&
        manualCreation.sessionId === sessionId &&
        analyzer?.id === manualCreation.context.analyzerId &&
        analyzer.modelId === manualCreation.context.modelId &&
        analyzerRouteFamily(analyzer.family ?? analyzer.deviceType ?? analyzer.model) ===
            manualCreation.context.family
    const manualRoute =
        renderSourceMatches && !diagnostic && !creating && selectedId === -1
            ? manualCreation.route
            : undefined
    useLayoutEffect(() => {
        if (manualRoute && manualCreation) manualVisited.current = manualCreation.token
    }, [manualRoute, manualCreation])
    const clearObsoleteManual = useEffectEvent(() => {
        if (
            manualCreation &&
            (!manualIdentityCurrent(manualCreation) ||
                (manualVisited.current === manualCreation.token && !manualCurrent(manualCreation)))
        )
            setManualCreation(null)
    })
    useEffect(() => {
        clearObsoleteManual()
    }, [uid, sessionId, analyzer, diagnostic, creating, selectedId, manualCreation])
    const manualCreationProtection: ManualCreationProtection | undefined = manualCreation
        ? {
              context: manualCreation.context,
              current: () => manualCurrent(manualCreation),
              validate: async () => {
                  const current = () => manualCurrent(manualCreation)
                  if (!current()) throw new Error('Контекст ручного создания маршрута изменился.')
                  const context = manualCreation.context
                  const [devices, models, currentTypes, savedRoutes, aggregate] = await Promise.all(
                      [
                          getAnalyzerSelectionRegistry(analyzer),
                          creationRepository.getModels(),
                          routesRepository.getTypes(),
                          routesRepository.getRoutes(context.uid),
                          getCreationAggregate(context.uid),
                      ],
                  )
                  if (!current()) throw new Error('Контекст ручного создания маршрута изменился.')
                  const registered =
                      devices.find((device) => device.id === context.analyzerId) ?? null
                  const checked = deriveLegacyCreationContext({
                      uid: context.uid,
                      aggregate,
                      analyzer: registered,
                      models,
                      types: currentTypes,
                      typeId: context.routeTypeId,
                  })
                  if (!checked.context || (checked.reason && checked.code !== 'no-fulcrums'))
                      throw new Error(
                          checked.reason || 'Не удалось подтвердить выбранный анализатор.',
                      )
                  if (
                      checked.context.name !== context.name ||
                      fingerprint(checked.context.fulcrumNumbers) !==
                          fingerprint(context.fulcrumNumbers)
                  )
                      throw new Error('Конфигурация агрегата изменилась. Откройте создание заново.')
                  if (
                      checked.context.modelId !== context.modelId ||
                      checked.context.family !== context.family ||
                      checked.context.template !== context.template
                  )
                      throw new Error(
                          'Модель прибора или вид маршрута изменились. Откройте создание заново.',
                      )
                  if (
                      savedRoutes.some(
                          (route) => route.id > 0 && route.routeTypeId === context.routeTypeId,
                      )
                  )
                      throw new Error('Маршрут этого вида уже существует. Откройте его из списка.')
                  if (!current()) throw new Error('Контекст ручного создания маршрута изменился.')
              },
          }
        : undefined
    function openManualCreation(context: LegacyCreationContext) {
        const current = live.current
        const devices = queryClient.getQueryData<RegisteredAnalyzer[]>(
            analyzerSelectionQueryKey(current.analyzer),
        )
        const registered = devices?.find((device) => device.id === context.analyzerId)
        if (
            !mounted.current ||
            !current.sessionId ||
            useSessionStore.getState().sessionId !== current.sessionId ||
            current.uid !== context.uid ||
            context.family !== 'STD500' ||
            current.analyzer?.id !== context.analyzerId ||
            registered?.modelId !== context.modelId ||
            analyzerRouteFamily(registered.family ?? registered.deviceType ?? registered.model) !==
                context.family
        ) {
            toast.warning(
                'Не удалось подтвердить прибор для ручного создания. Обновите список приборов.',
            )
            return
        }
        const empty = emptyStd500Route(context.uid, context.routeTypeId)
        setManualCreation({
            context: structuredClone(context),
            route: {...empty, name: context.name, raw: {...empty.raw, name: context.name}},
            sessionId: current.sessionId,
            token: Symbol('manual-route-creation'),
        })
        setParams((previous) => {
            const next = new URLSearchParams(previous)
            next.delete('action')
            next.delete('createType')
            next.delete('createFamily')
            next.delete('function')
            next.set('route', '-1')
            return next
        })
    }
    return {
        route: manualRoute,
        open: openManualCreation,
        protection: manualRoute ? manualCreationProtection : undefined,
    }
}
