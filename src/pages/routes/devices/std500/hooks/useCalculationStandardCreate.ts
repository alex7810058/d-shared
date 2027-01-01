import {useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {routesRepository} from '../../../api/routes-repository'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import {manualRouteDevices, std3300RouteDeviceCode} from '../../../model/creation'
import type {MeasureRoute} from '../../../model/types'
import {creationTemplate} from '../../../utils/creation-template'
import {routeCreationFamily} from '../../../utils/route-legacy-actions'
import {unwrap} from '../../../utils/utils'
import {createStd500Calculation} from '../api/std500-calculation-create'
import type {
    CalculationStandardFamily,
    DeviceCalculationFamily,
} from '../model/calculation-standard-family'
import {useDeviceCalculationCapabilities} from './useDeviceCalculationCapabilities'

function isDeviceRoute(source: MeasureRoute, family: DeviceCalculationFamily) {
    const code = family === 'FALCON' ? manualRouteDevices.FALCON.code : std3300RouteDeviceCode
    if (source.raw.targetDeviceTypeCode != null) return source.raw.targetDeviceTypeCode === code
    return (
        source.items.length > 0 &&
        source.items.every(({measurementConfig}) => {
            const body = unwrap(measurementConfig)?.body ?? measurementConfig
            const deviceCode = body.legacyDeviceTypeField ?? body.LegacyDeviceTypeField
            if (family === 'FALCON' && deviceCode != null) return Number(deviceCode) === code
            const model =
                body?.deviceType ?? body?.DeviceType ?? body?.deviceTypeName ?? body?.DeviceTypeName
            return typeof model === 'string' && model.trim().toUpperCase() === family
        })
    )
}

/** Предлагает создать отсутствующий стандарт DiesSP и проверяет результат чтением. */
export function useCalculationStandardCreate(
    page: RoutesPageModel,
    uid: number,
    autoOpen: boolean,
) {
    const existing = page.route
    const sourceId = existing?.raw.measureRouteId ?? page.measurementId
    const eligible =
        !!page.sessionId &&
        page.routes.isSuccess &&
        !page.unavailable &&
        !page.calculationReadOnly &&
        !existing?.items.length &&
        typeof sourceId === 'number' &&
        sourceId > 0 &&
        (existing !== undefined || page.selectedId === null)
    const client = useQueryClient()
    const routes = useQuery({
        queryKey: queryKeys.routesEditor.list(uid, false),
        queryFn: () => routesRepository.getRoutes(uid),
        enabled: eligible,
        retry: false,
    })
    const source = routes.data?.find((row) => row.id === sourceId)
    const savedFamily = routeCreationFamily(source)
    const mainKind = page.types.data?.some(
        ({id, name}) => id === source?.routeTypeId && creationTemplate(name) === 'standard',
    )
    const family: CalculationStandardFamily | undefined =
        source && mainKind && isDeviceRoute(source, 'FALCON')
            ? 'FALCON'
            : source && isDeviceRoute(source, 'STD3300')
              ? mainKind
                  ? 'STD3300'
                  : undefined
              : mainKind && (savedFamily === 'STD500' || savedFamily === 'STD510')
                ? savedFamily
                : undefined
    const capabilities = useDeviceCalculationCapabilities(eligible ? family : undefined)
    const [confirming, setConfirming] = useState(autoOpen)
    const [busy, setBusy] = useState(false)
    const writing = useRef(false)
    const active = useRef(true)
    useEffect(() => {
        active.current = true
        return () => {
            active.current = false
        }
    }, [])
    const available = !!(
        eligible &&
        routes.isSuccess &&
        source &&
        family &&
        capabilities.data?.create
    )
    async function apply() {
        if (writing.current || !available || !source || !family) return
        const isCurrent = () =>
            active.current && page.sessionId === useSessionStore.getState().sessionId
        writing.current = true
        setBusy(true)
        try {
            const {route, created} = await createStd500Calculation(
                uid,
                source.id,
                existing?.id,
                family,
                isCurrent,
            )
            if (!isCurrent()) return
            const key = queryKeys.routesEditor.list(uid, true)
            await client.cancelQueries({queryKey: key, exact: true}, {revert: false})
            if (!isCurrent()) return
            client.setQueryData<MeasureRoute[]>(key, (rows) => [
                ...(rows ?? []).filter(({id}) => id !== route.id),
                route,
            ])
            page.select('route', String(route.id))
            setConfirming(false)
            if (created) toast.success('Расчётный маршрут создан.')
        } catch (error) {
            if (isCurrent())
                toast.error('Не удалось подтвердить создание расчётного маршрута.', {
                    description: error instanceof Error ? error.message : undefined,
                })
        } finally {
            writing.current = false
            if (isCurrent()) {
                setBusy(false)
                void client.invalidateQueries({queryKey: queryKeys.routesEditor.list(uid, true)})
                void client.invalidateQueries({queryKey: queryKeys.home.diagnosisRoute(uid, null)})
            }
        }
    }

    return {
        available,
        enabled: available && !busy,
        busy,
        confirming,
        open: () => setConfirming(true),
        close: () => {
            if (!writing.current) setConfirming(false)
        },
        apply,
        measureRouteId: eligible && routes.isSuccess ? source?.id : undefined,
        sourceName: source?.name,
        sourcePending: eligible && routes.isPending,
        sourceError: eligible && routes.isError,
        retrySource: routes.refetch,
        family,
        capabilityPending: eligible && !!family && capabilities.isPending,
        capabilityMissing:
            eligible && !!family && !capabilities.isPending && !capabilities.data?.create,
    }
}
