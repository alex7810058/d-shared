import {useQuery} from '@tanstack/react-query'
import {useMemo, useState, type SetStateAction} from 'react'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

import type {ConfigKind, MeasureRoute} from '../../../model/types'
import {resolveAggregateFulcrums} from '../../../utils/fulcrum-numbering'
import {std3300EditorRepository, type Std3300FunctionPlan} from '../api/std3300-editor-repository'
import {std3300StandardDraftItems} from '../model/std3300-edit'

/** Готовит штатный состав СТД-3300 для записи сразу или через черновик ветки. */
export function useStd3300MeasureStandard(
    route: MeasureRoute,
    kind: ConfigKind | null,
    enabled: boolean,
) {
    const [base, setBase] = useState<{route: MeasureRoute; kind: ConfigKind} | null>(null)
    const [draft, setDraft] = useState<Std3300FunctionPlan | null>(null)
    const [applying, setApplying] = useState(false)
    const targetSupported = enabled && route.id > 0
    const {data: supported} = useQuery({
        queryKey: queryKeys.routesEditor.std3300StandardCapabilities,
        queryFn: () => std3300EditorRepository.supportsStandardReplacement(),
        enabled: targetSupported,
        retry: false,
    })
    const available = targetSupported && !!kind && supported === true
    const preview = useMemo(() => (draft ? std3300StandardDraftItems(draft) : undefined), [draft])

    function setConfirm(value: SetStateAction<boolean>, blocked: boolean, busy: boolean) {
        const open = typeof value === 'function' ? value(!!base) : value
        if (open && available && kind && !blocked) setBase({route, kind})
        if (!open && !busy) setBase(null)
    }

    async function apply(
        work: (action: () => Promise<void>) => Promise<void>,
        isCurrent: () => boolean,
        write: (plan: Std3300FunctionPlan, isCurrent: () => boolean) => Promise<void>,
    ) {
        if (!base || !available || !isCurrent()) return
        setBase(null)
        await work(async () => {
            setApplying(true)
            try {
                const {route, kind} = base
                const fulcrumNumbers = await diezApi.request(
                    {iface: apiIfaces.unit, method: apiMethods.getList, where: 'id = ' + route.uid},
                    (data) =>
                        resolveAggregateFulcrums(data, route.uid).fulcrumNumbers.filter(
                            (number) => number <= 1000,
                        ),
                    {isCurrent},
                )
                if (!fulcrumNumbers.length)
                    throw new Error(
                        'В конфигурации агрегата нет реальных опор для стандартного маршрута.',
                    )
                if (!isCurrent()) return
                const plan = await std3300EditorRepository.plan(route, {
                    action: 'replace-standard',
                    kind,
                    scope: {kind: 'route', fulcrumNumbers},
                })
                if (isCurrent()) await write(plan, isCurrent)
            } finally {
                setApplying(false)
            }
        })
    }

    return {available, applying, confirm: !!base, draft, setDraft, preview, setConfirm, apply}
}
