import {useEffect, useEffectEvent, useRef} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {isVerifiedEmptyConfiguration} from '../../../api/creation-source-repository'
import type {MeasureRoute} from '../../../model/types'
import {resolveAggregateFulcrums} from '../../../utils/fulcrum-numbering'
import type {ManualRouteAddContext, ManualRouteContextRequest} from './useManualRouteFunctionEditor'

const units = z.array(z.looseObject({id: z.int().positive(), unitid: z.string()}))

/** Загружает исходные данные для формы добавления функции. */
export function useManualRouteFunctionAdd({
    route,
    scope,
    current,
    blocked,
    work,
    request,
    onConsumed,
    setAddDirty,
    setAddForm,
}: {
    route: MeasureRoute
    scope: symbol
    current: () => boolean
    blocked: boolean
    work: (action: () => Promise<void>) => Promise<void>
    request?: Extract<ManualRouteContextRequest, {action: 'add'}>
    onConsumed?: (version: number) => void
    setAddDirty: (value: boolean) => void
    setAddForm: (value: {
        scope: symbol
        value: {identity: string; fulcrums: number[]; context?: ManualRouteAddContext}
    }) => void
}) {
    const consumedRequest = useRef<number | null>(null)
    async function startAdd(initialContext?: ManualRouteAddContext) {
        if (blocked) return
        await work(async () => {
            const context = await diezApi.request(
                {
                    iface: apiIfaces.unit,
                    method: apiMethods.getList,
                    where: `id = ${route.uid}`,
                },
                (data) => {
                    const rows = parseSchema(units, data)
                    const matches = rows.filter((row) => row.id === route.uid)
                    const row = matches[0]
                    if (matches.length !== 1 || !row?.unitid.trim())
                        throw new Error('Не удалось определить приборное обозначение агрегата.')
                    return {
                        identity: row.unitid,
                        fulcrums: isVerifiedEmptyConfiguration(row)
                            ? []
                            : resolveAggregateFulcrums(data, route.uid).fulcrumNumbers,
                    }
                },
                {isCurrent: current},
            )
            if (!current()) return
            setAddDirty(false)
            setAddForm({scope, value: {...context, context: initialContext}})
        })
    }

    const startContextAdd = useEffectEvent(startAdd)
    useEffect(() => {
        if (!request || consumedRequest.current === request.version) return
        consumedRequest.current = request.version
        onConsumed?.(request.version)
        if (blocked) {
            toast.warning('Завершите текущее изменение функции перед добавлением новой.')
            return
        }
        if (request.target.kind === 'route') void startContextAdd()
        else if (request.target.kind === 'direction') {
            const {fulcrumNo, direction} = request.target
            void startContextAdd({fulcrumNo, direction})
        }
    }, [blocked, request, onConsumed])

    return {startAdd}
}
