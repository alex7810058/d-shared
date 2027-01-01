import {useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys, RequestContextChangedError} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {std3300RouteName} from '../../../utils/utils'
import {std3300EditorRepository, Std3300UncertainError} from '../api/std3300-editor-repository'
import {
    Std3300KindUncertainError,
    Std3300KindStaleError,
    std3300KindChangeRepository,
    type Std3300KindPlan,
} from '../api/std3300-kind-change'
import {
    newStd3300FormFields,
    readStd3300FormFields,
    selectStd3300ScalarMode,
    updateStd3300MeasurementConfig,
    type Std3300FormFields,
    type Std3300ScalarMode,
} from '../model/std3300-form'

type Kind = 'Signal' | 'Scalar'
type KindRecovery = {plan: Std3300KindPlan; edits?: Partial<Std3300FormFields>}

async function saveParameters(
    route: MeasureRoute,
    itemId: number,
    fields: Std3300FormFields,
    isCurrent: () => boolean,
) {
    const config = route.items.find(({id}) => id === itemId)?.raw.measurementConfig
    if (!config || typeof config !== 'object' || Array.isArray(config))
        throw new Error('Параметры функции недоступны.')
    const plan = await std3300EditorRepository.plan(route, {
        action: 'edit',
        itemId,
        measurementConfig: updateStd3300MeasurementConfig(config, fields),
    })
    const result = await std3300EditorRepository.apply(plan, isCurrent)
    if (!result.route) throw new Error('Не удалось получить сохранённую функцию.')
    return result.route
}

/** Запрашивает и применяет смену типа из основной формы функции. */
export function useStd3300KindChange(
    route: MeasureRoute,
    item: RouteItem | null,
    page: RoutesPageModel,
    enabled: boolean,
) {
    const client = useQueryClient()
    const recoveryKey = queryKeys.routesEditor.std3300KindRecovery(route.uid, route.id)
    const [selection, select] = useState<{
        itemId: number
        kind: Kind
        mode: Std3300ScalarMode
        edits?: Partial<Std3300FormFields>
    } | null>(null)
    const [busy, setBusy] = useState(false)
    const locked = useRef(false)
    const scope = useRef<symbol | null>(null)
    const itemId = item?.id
    useLayoutEffect(() => {
        if (!enabled) return
        scope.current = Symbol()
        return () => {
            scope.current = null
        }
    }, [enabled, route.uid, route.id, itemId, page.sessionId])

    if (selection && selection.itemId !== itemId) select(null)
    const source = enabled && item ? readStd3300FormFields(item) : null
    const recovery = enabled ? client.getQueryData<KindRecovery>(recoveryKey) : undefined
    const target =
        source && selection && selection.itemId === itemId && selection.kind !== source.inputKind
            ? selection
            : null
    const active = !!target || !!recovery || busy
    const targetMode = target?.kind === 'Signal' ? ('Ordinary' as const) : target?.mode
    const preview = useQuery({
        queryKey: queryKeys.routesEditor.std3300KindPreview(
            route.uid,
            route.id,
            itemId,
            target?.kind,
            targetMode,
        ),
        queryFn: async ({signal}) => {
            if (!target || !targetMode) throw new Error('Выберите тип данных.')
            const startedIn = scope.current
            const isCurrent = () =>
                !!startedIn &&
                scope.current === startedIn &&
                !signal.aborted &&
                useSessionStore.getState().sessionId === page.sessionId
            return std3300KindChangeRepository.preview(
                route.uid,
                route.id,
                target.itemId,
                target.kind,
                targetMode,
                isCurrent,
            )
        },
        enabled: !!target && !recovery && !busy,
        retry: false,
        gcTime: 0,
        refetchOnWindowFocus: false,
    })
    const previewFields = target ? preview.data?.fields : undefined
    const fields = previewFields && {...previewFields, ...target?.edits}
    let pendingRouteName: string | null = null
    if (source && target && !previewFields) {
        const targetDefaults =
            target.kind === 'Signal'
                ? newStd3300FormFields(source.fulcrumNo)
                : selectStd3300ScalarMode(
                      {...source, legacySynchField: ((source.legacySynchField ?? 0) & 0xf0) | 0x0f},
                      target.mode,
                  )
        pendingRouteName = target.edits?.customRouteName ?? std3300RouteName(targetDefaults)
    }
    const candidate = recovery?.plan ?? (target ? preview.data?.plan : undefined)
    const manualEdits = recovery?.edits ?? target?.edits
    const previewReady = preview.isSuccess && !preview.isFetching
    const canEditFields = !!fields && previewReady && !busy && !recovery
    useRouteProtection(page.routeNavigation, active, busy, active, busy, active)
    const previewError = target && preview.error
    useEffect(() => {
        if (previewError) toast.error(previewError.message)
    }, [previewError])

    function changeKind(kind: Kind) {
        if (!item || !source || locked.current || recovery) return
        select(kind === source.inputKind ? null : {itemId: item.id, kind, mode: 'WaveRms'})
    }

    function changeMode(mode: Std3300ScalarMode) {
        if (target?.kind === 'Scalar' && mode !== target.mode && !locked.current && !recovery) {
            const customRouteName = target.edits?.customRouteName
            select({
                itemId: target.itemId,
                kind: target.kind,
                mode,
                ...(customRouteName === undefined ? {} : {edits: {customRouteName}}),
            })
        }
    }

    function editFields(next: Std3300FormFields) {
        if (!canEditFields || !target || !previewFields || locked.current) return
        const changed = (Object.keys(next) as Array<keyof Std3300FormFields>)
            .filter((key) => next[key] !== previewFields[key])
            .map((key) => [key, next[key]])
        select({...target, edits: changed.length ? Object.fromEntries(changed) : undefined})
    }

    async function save(
        onConfirmed: (
            typeSaved: MeasureRoute,
            saved: MeasureRoute,
            itemId: number,
            remaining?: Std3300FormFields,
        ) => void,
    ) {
        const sessionId = useSessionStore.getState().sessionId
        const startedIn = scope.current
        if (
            !candidate ||
            locked.current ||
            !sessionId ||
            !startedIn ||
            (!previewReady && !recovery)
        )
            return
        const isCurrent = () =>
            scope.current === startedIn && useSessionStore.getState().sessionId === sessionId
        locked.current = true
        setBusy(true)
        try {
            const result = recovery
                ? await std3300KindChangeRepository.reconcile(candidate, isCurrent)
                : await std3300KindChangeRepository.apply(candidate, isCurrent)
            if (!isCurrent()) return
            client.removeQueries({queryKey: recoveryKey, exact: true})
            let saved = result.route
            const currentItem = result.route.items.find(({id}) => id === candidate.targetItemId)
            const currentFields = currentItem && readStd3300FormFields(currentItem)
            const confirmedKind =
                currentFields?.inputKind === candidate.toKind &&
                currentFields.mode === candidate.toMode
            let remaining =
                manualEdits && currentFields && currentFields.mode === candidate.toMode
                    ? {...currentFields, ...manualEdits}
                    : undefined
            let parameterError: string | undefined
            if (confirmedKind) {
                if (result.matches && remaining && !recovery) {
                    try {
                        saved = await saveParameters(
                            saved,
                            candidate.targetItemId,
                            remaining,
                            isCurrent,
                        )
                        remaining = undefined
                    } catch (error) {
                        if (!isCurrent()) return
                        if (error instanceof Std3300UncertainError) {
                            client.setQueryData(
                                queryKeys.routesEditor.std3300EditRecovery(route.uid, route.id),
                                error.plan,
                            )
                            parameterError =
                                'Тип сохранён. Результат записи параметров нужно проверить.'
                        } else {
                            parameterError = 'Тип сохранён. Параметры остались в черновике.'
                        }
                    }
                } else if (!result.matches && remaining)
                    parameterError = 'Тип сохранён. Параметры остались в черновике.'
                if (!isCurrent()) return
            }
            const keepDraft =
                !confirmedKind && !!target?.edits && currentFields?.inputKind === candidate.fromKind
            await client.cancelQueries(
                {queryKey: queryKeys.routesEditor.list(route.uid, false), exact: true},
                {revert: false},
            )
            if (!isCurrent()) return
            if (confirmedKind) onConfirmed(result.route, saved, candidate.targetItemId, remaining)
            if (!keepDraft) select(null)
            page.acceptSaved(saved, itemId ?? candidate.targetItemId)
            if (keepDraft) await preview.refetch()
            if (!isCurrent()) return
            void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
            void client.invalidateQueries({
                queryKey: queryKeys.routesEditor.std3300Native.route(route.uid, route.id),
            })
            void client.invalidateQueries({
                queryKey: queryKeys.routesEditor.std3300Native.topologyRoute(route.uid, route.id),
            })
            if (parameterError) toast.error(parameterError)
            else if (confirmedKind)
                toast.success(
                    remaining
                        ? 'Тип данных сохранён. Параметры остались в черновике.'
                        : manualEdits && result.matches && !recovery
                          ? 'Тип данных и параметры сохранены.'
                          : 'Тип данных сохранён.',
                )
            else
                toast.error(
                    keepDraft
                        ? 'Не удалось сохранить тип данных. Параметры остались в черновике.'
                        : 'Не удалось подтвердить смену типа. Показаны актуальные данные маршрута.',
                )
        } catch (error) {
            if (!isCurrent() || error instanceof RequestContextChangedError) return
            if (error instanceof Std3300KindUncertainError)
                client.setQueryData(recoveryKey, {plan: candidate, edits: manualEdits})
            toast.error(error instanceof Error ? error.message : 'Не удалось изменить тип данных.')
            if (error instanceof Std3300KindStaleError)
                await Promise.all([page.routes.refetch(), preview.refetch()])
            else if (!(error instanceof Std3300KindUncertainError)) {
                if (!manualEdits) select(null)
                void page.routes.refetch()
            }
        } finally {
            locked.current = false
            setBusy(false)
        }
    }

    return {
        available: !!source,
        target,
        targetMode,
        active,
        recovery: !!recovery,
        busy,
        fields,
        pendingRouteName,
        canEditFields,
        changeKind,
        changeMode,
        editFields,
        save,
        saveLabel: recovery ? 'Проверить сохранение' : undefined,
        cancel: () => select(null),
        canSave: !!candidate && !busy && (!!recovery || previewReady),
        canCancel: !!target && !busy && !recovery,
    }
}

export type Std3300KindChange = ReturnType<typeof useStd3300KindChange> & {blocked: boolean}
