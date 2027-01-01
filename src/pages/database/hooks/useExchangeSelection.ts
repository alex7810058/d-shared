import {useQuery} from '@tanstack/react-query'
import {useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {knownRouteSelections, readExchangeRoutes} from '../api/etalon-update-routes'
import type {EtalonUpdateDirection} from '../model/etalon-update'
import type {RouteSelections} from '../model/etalon-update-routes'
import {readExchangeProfile, saveExchangeProfile} from '../utils/exchange-profile'
import {routeExchangeSelection} from '../utils/exchange-routes'
import {useAggregateEtalonUpdate} from './useAggregateEtalonUpdate'
import {useMissingEtalon} from './useMissingEtalon'

type ExchangeForm = {
    etalonId: string
    mask: number
    direction: EtalonUpdateDirection
    routeSlots: RouteSelections
}
type Selection = {
    id: number
    templateName: string | null
    fixed?: {etalonId: number; revision: number}
    canApply: boolean
    refreshProperties: () => Promise<void>
}

/** Связывает выбор с текстом «Эталон». Происхождение агрегата при поиске не используется. */
export function useExchangeSelection({
    id,
    templateName,
    fixed,
    canApply,
    refreshProperties,
}: Selection) {
    const userId = useSessionStore((state) => state.user?.id)
    const [profile] = useState(() => readExchangeProfile(userId))
    const update = useAggregateEtalonUpdate(id, canApply, refreshProperties, !!fixed)
    const form = useForm<ExchangeForm>({
        defaultValues: {
            etalonId: '',
            mask: profile.mask,
            direction: fixed ? 'etalon-to-unit' : profile.direction,
            routeSlots: ['', '', ''],
        },
    })
    const [choice, mask, direction, picks] = useWatch({
        control: form.control,
        name: ['etalonId', 'mask', 'direction', 'routeSlots'],
    })
    const reverse = direction === 'unit-to-etalon'
    const catalog = update.catalog
    const list = catalog.isFetchedAfterMount && !catalog.isError ? catalog.data : undefined
    const current = choice
        ? list?.find((row) => String(row.etalonId) === choice)
        : list?.find((row) => templateName && row.templateName === templateName)
    const etalonId = fixed?.etalonId ?? current?.etalonId
    const absent = !!list && !fixed && !choice && !!templateName && !current
    const missing = useMissingEtalon(
        id,
        templateName ?? '',
        absent && reverse && update.canApply && !update.busy,
    )
    const routesSelected = Boolean(mask & 8)
    const etalonRoutes = useQuery({
        queryKey: queryKeys.database.etalonExchangeRoutes('etalon', etalonId ?? 0),
        queryFn: () => readExchangeRoutes('etalon', etalonId!),
        enabled: routesSelected && !!etalonId,
        retry: false,
    })
    const workingRoutes = useQuery({
        queryKey: queryKeys.database.etalonExchangeRoutes('unit', id),
        queryFn: () => readExchangeRoutes('unit', id),
        enabled: routesSelected && !!etalonId,
        retry: false,
    })
    const routeSlots = picks.some(Boolean)
        ? picks
        : (knownRouteSelections(workingRoutes.data) ?? picks)
    const routes = routesSelected
        ? routeExchangeSelection(reverse, routeSlots, etalonRoutes.data, workingRoutes.data)
        : undefined
    const selection = {
        etalonId: etalonId ?? 0,
        mask,
        direction,
        routes,
        expectedRevision: fixed?.revision,
        expectedTemplateName: choice || fixed ? undefined : (templateName ?? undefined),
    }
    const [requested, setRequested] = useState<typeof selection>()
    function preview() {
        if (absent) {
            if (reverse) missing.setConfirm(true)
            else toast.error(`Эталон «${templateName}» не найден.`)
            return
        }
        update.clear()
        setRequested(selection)
        void update.preview(selection)
    }
    // Фоновое чтение может заменить автоматически выбранный эталон или карту маршрутов.
    const currentPreview =
        requested?.etalonId === selection.etalonId &&
        requested.mask === mask &&
        requested.direction === direction &&
        requested.expectedRevision === selection.expectedRevision &&
        requested.expectedTemplateName === selection.expectedTemplateName &&
        requested.routes?.etalon === routes?.etalon &&
        requested.routes?.working === routes?.working
    const busy = !!update.busy || missing.busy
    const outcomeVisible = !!(update.outcome || update.fullOutcome || missing.result)
    const unavailable = busy || outcomeVisible || !update.canApply
    const resetRoutes = () => {
        form.setValue('routeSlots', ['', '', ''])
        missing.setConfirm(false)
        update.clear()
    }
    const remember = () => saveExchangeProfile(userId, {mask, ...(!fixed ? {direction} : {})})
    return {
        preview,
        update: currentPreview
            ? update
            : {
                  ...update,
                  plan: undefined,
                  fullPlan: undefined,
                  difference: undefined,
                  blockMismatch: undefined,
              },
        missing,
        form,
        mask,
        direction,
        reverse,
        absent,
        etalonId,
        selection,
        unavailable,
        busy,
        outcomeVisible,
        routesSelected,
        etalonRoutes,
        workingRoutes,
        routeSlots,
        resetRoutes,
        remember,
        routesLoading: workingRoutes.isFetching || etalonRoutes.isFetching,
        routesError: workingRoutes.isError || etalonRoutes.isError,
    }
}
