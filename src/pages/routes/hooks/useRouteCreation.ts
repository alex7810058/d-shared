import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {creationRepository, CreationUncertainError} from '../api/creation-repository'
import {reconcileNewRoute, RouteSaveUncertainError} from '../api/route-save'
import {routesRepository} from '../api/routes-repository'
import {standardPreviewRepository} from '../api/standard-preview-repository'
import {
    isStandardWriteRejected,
    manualStandardRepository,
    standardRouteErrorMessage,
    type ManualStandardRecovery,
} from '../devices/manual/api/manual-standard-repository'
import {manualRouteDevices, type ManualRouteCreation, type Std3300Creation} from '../model/creation'
import type {LegacyCreationContext} from '../model/legacy-creation'
import type {MeasureRoute, RouteOption} from '../model/types'
import {
    initialStd3300Config,
    reconcileManualCreation,
    reconcileStd3300Creation,
} from '../utils/creation'
import {creationTemplate, standardRouteKinds} from '../utils/creation-template'
import {
    creationProfile,
    unsupportedCreationProfile,
    verifyCreationPreview,
} from '../utils/legacy-creation-capabilities'
import {emptyStd500Route} from '../utils/standard-preview'
import {fingerprint} from '../utils/utils'
import {useRouteCreationSources} from './useRouteCreationSources'
import {useRouteProtection, type RouteNavigation} from './useRouteProtection'

type CreationScope = {inputKey: string; sessionId: symbol | null}
type ScopedCreation = {scope: CreationScope}
type CreationConfirmation = ScopedCreation & {
    context: LegacyCreationContext
    fulcrumNo?: number
    emptyManual?: true
}
type ManualCreationRecovery = {
    input: ManualRouteCreation
    sessionId: symbol | null
    pending: boolean
    standard: boolean
    expectedId?: number
    message?: string
}

/** Подтверждает и сверяет создание в пустом виде маршрута. */
export function useRouteCreation(
    uid: number,
    types: RouteOption[],
    navigation: RouteNavigation,
    close: (id?: number) => void,
    initialTypeId?: number,
    onManualCreation?: (context: LegacyCreationContext) => void,
    onEmptyManualCreated?: (route: MeasureRoute) => void,
) {
    const [choice, setChoice] = useState({preset: initialTypeId, value: initialTypeId})
    if (choice.preset !== initialTypeId) setChoice({preset: initialTypeId, value: initialTypeId})
    const mains = types.filter((type) => creationTemplate(type.name) === 'standard')
    const typeId = choice.value ?? (mains.length === 1 ? mains[0]!.id : undefined)
    const source = useRouteCreationSources(uid, types, typeId)
    const sessionId = useSessionStore((state) => state.sessionId)
    const {selected} = source
    const typeSelected =
        selected?.deviceTypeCode === manualRouteDevices.FALCON.code ||
        selected?.deviceTypeCode === manualRouteDevices.STD510.code
    const inputKey = fingerprint({
        uid,
        typeId,
        analyzer: typeSelected ? {...selected, modelId: undefined} : selected,
    })
    const [scope, setScope] = useState({inputKey, sessionId})
    if (scope.inputKey !== inputKey || scope.sessionId !== sessionId)
        setScope({inputKey, sessionId})
    const currentScope = useRef(scope)
    useLayoutEffect(() => {
        currentScope.current = scope
    }, [scope])
    const mounted = useRef(false)
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    const [confirmation, setConfirmation] = useState<CreationConfirmation | null>(null)
    const [saving, setSaving] = useState(false)
    const [message, setMessage] = useState('')
    const [recovery, setRecovery] = useState<
        | (ScopedCreation &
              ({error: RouteSaveUncertainError} | {input: Std3300Creation; existingIds: number[]}))
        | null
    >(null)
    const locked = useRef(false)
    const [completion, setCompletion] = useState<
        | (ScopedCreation & {
              kind: 'saved'
              route: MeasureRoute
              warnings: string[]
              openFunctionEditor?: boolean
          })
        | (ScopedCreation & {kind: 'manual'; context: LegacyCreationContext})
        | null
    >(null)
    const applied = useRef(completion)
    const client = useQueryClient()
    const recoveryKey = queryKeys.routesEditor.manualCreationRecovery(uid, typeId)
    const recoveryQuery = useQuery<ManualCreationRecovery | null>({
        queryKey: recoveryKey,
        queryFn: skipToken,
        gcTime: Infinity,
    })
    const manualRecovery = recoveryQuery.data?.sessionId === sessionId ? recoveryQuery.data : null
    function hasPendingManualCreation() {
        return client.getQueryData<ManualCreationRecovery>(recoveryKey)?.sessionId === sessionId
    }
    useRouteProtection(navigation, false, saving)
    const context = source.decision.context
    const canCreateManualHeader = context?.deviceTypeCode !== undefined
    const canManual =
        !!sessionId &&
        ((context?.family === 'STD500' && !!onManualCreation) ||
            (context?.family === 'STD3300' && source.synthesisSupported === true) ||
            canCreateManualHeader) &&
        (!source.decision.reason ||
            source.decision.code === 'no-fulcrums' ||
            canCreateManualHeader) &&
        (context?.family !== 'STD500' || !!creationProfile(context, source.capabilities)) &&
        !source.loading &&
        !source.failed &&
        !source.existing.length &&
        !recovery &&
        !manualRecovery
    const isCurrent = (expected: CreationScope) =>
        mounted.current &&
        currentScope.current === expected &&
        !!expected.sessionId &&
        useSessionStore.getState().sessionId === expected.sessionId
    function acceptCreated(created: MeasureRoute, openFunctionEditor?: boolean) {
        client.setQueryData<MeasureRoute[]>(queryKeys.routesEditor.list(uid, false), (rows) => [
            ...(rows ?? []).filter((row) => row.id !== created.id),
            created,
        ])
        void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(uid)})
        toast.success('Маршрут создан')
        if (openFunctionEditor && onEmptyManualCreated) onEmptyManualCreated(created)
        else close(created.id)
    }
    useEffect(() => {
        if (!completion || saving || applied.current === completion || !isCurrent(completion.scope))
            return
        applied.current = completion
        if (completion.kind === 'manual') onManualCreation?.(completion.context)
        else {
            acceptCreated(completion.route, completion.openFunctionEditor)
            for (const warning of [...new Set(completion.warnings)]) toast.warning(warning)
        }
    })
    function requestCreate() {
        if (locked.current || recovery || hasPendingManualCreation() || completion?.scope === scope)
            return
        if (!sessionId || useSessionStore.getState().sessionId !== sessionId) {
            toast.warning('Рабочая сессия завершилась. Войдите в систему повторно.')
            return
        }
        if (source.reason || !context || source.existing.length) {
            toast.warning(source.reason || 'Маршрут этого вида уже существует.')
            return
        }
        setMessage('')
        setConfirmation({context: structuredClone(context), scope})
    }
    function requestFirstFulcrum() {
        if (!canManual || locked.current || !context || context.family !== 'STD3300') return
        setMessage('')
        setConfirmation({
            context: structuredClone(context),
            scope,
            fulcrumNo: context.fulcrumNumbers[0] ?? 0,
        })
    }
    async function create(mode: 'confirmed' | 'manual' | 'empty-header' = 'confirmed') {
        const manual = mode === 'manual'
        const requested: CreationConfirmation | null =
            mode === 'confirmed'
                ? confirmation
                : context && {
                      context,
                      scope,
                      emptyManual: mode === 'empty-header' ? true : undefined,
                  }
        if (
            !requested ||
            locked.current ||
            recovery ||
            hasPendingManualCreation() ||
            !isCurrent(requested.scope)
        )
            return
        if (mode !== 'confirmed' && !canManual) return
        locked.current = true
        setSaving(true)
        setMessage('')
        setConfirmation(null)
        const current = () => isCurrent(requested.scope)
        let std3300Input: Std3300Creation | undefined
        let existingIds: number[] = []
        let manualEntry: ManualCreationRecovery | undefined
        try {
            const fresh = await source.refresh(current)
            if (!fresh || !current()) return
            if (fresh.existing.length)
                throw new Error('Маршрут этого вида уже есть в списке. Откройте его из списка.')
            const next = fresh.decision.context
            if (manual && next && next.family !== 'STD500')
                throw new Error(
                    'Параметры выбранного прибора изменились. Проверьте его и повторите действие.',
                )
            const allowedEmpty =
                (manual || requested.fulcrumNo !== undefined) &&
                fresh.decision.code === 'no-fulcrums'
            const headerAllowed = requested.emptyManual && next?.deviceTypeCode !== undefined
            if (!next || (fresh.decision.reason && !allowedEmpty && !headerAllowed))
                throw new Error(fresh.decision.reason || 'Не удалось определить данные создания.')
            const profile = creationProfile(next, fresh.capabilities)
            if (next.family === 'STD500' && !profile) throw new Error(unsupportedCreationProfile)
            if (manual) {
                setCompletion({
                    kind: 'manual',
                    context: next,
                    scope: requested.scope,
                })
                return
            }
            if (fingerprint(next) !== fingerprint(requested.context))
                throw new Error(
                    requested.emptyManual
                        ? 'Данные создания изменились. Проверьте их и повторите действие.'
                        : 'Данные создания изменились. Проверьте их и подтвердите создание повторно.',
                )
            if (next.deviceTypeCode !== undefined) {
                if (hasPendingManualCreation()) return
                const {uid, family, routeTypeId, name} = next
                const routeKind = standardRouteKinds[next.template]
                if (!requested.emptyManual) {
                    try {
                        await manualStandardRepository.checkComposition(
                            family,
                            uid,
                            routeKind,
                            current,
                        )
                    } catch (error) {
                        throw new Error(standardRouteErrorMessage(error))
                    }
                    if (!current() || hasPendingManualCreation()) return
                }
                manualEntry = {
                    input: {uid, family, routeTypeId, name},
                    sessionId: requested.scope.sessionId,
                    pending: true,
                    standard: !requested.emptyManual,
                }
                client.setQueryData(recoveryKey, manualEntry)
                let saved = await creationRepository.createManual(manualEntry.input, current)
                if (useSessionStore.getState().sessionId !== requested.scope.sessionId) return
                client.setQueryData<ManualCreationRecovery | null>(recoveryKey, null)
                manualEntry = undefined
                const listKey = queryKeys.routesEditor.list(uid, false)
                if (!current()) {
                    void client.invalidateQueries({queryKey: listKey})
                    return
                }
                if (!requested.emptyManual) {
                    const sameSession = () =>
                        useSessionStore.getState().sessionId === requested.scope.sessionId
                    const standardKey = queryKeys.routesEditor.standardRecovery(uid, saved.id)
                    let attempt: ManualStandardRecovery | undefined
                    let verified = false
                    try {
                        const plan = await manualStandardRepository.preview(
                            family,
                            uid,
                            saved.id,
                            routeKind,
                            current,
                        )
                        if (!current()) return
                        if (plan.sourceItemCount !== 0)
                            throw new Error(
                                'В маршруте уже появились функции. Откройте его и проверьте состав.',
                            )
                        if (
                            plan.plannedMeasureRoute.routeTypeId !== routeTypeId ||
                            plan.plannedMeasureRoute.name !== name
                        )
                            throw new Error('В предпросмотре изменились вид или название маршрута.')
                        if (
                            client.getQueryData<ManualStandardRecovery | null>(standardKey)
                                ?.session === requested.scope.sessionId
                        )
                            throw new Error(
                                'В редакторе уже запущена запись. Откройте маршрут и проверьте результат.',
                            )
                        client.setQueryDefaults(standardKey, {gcTime: Infinity})
                        attempt = {
                            session: requested.scope.sessionId!,
                            plan,
                            previousIds: [],
                            phase: 'writing',
                        }
                        client.setQueryData(standardKey, attempt)
                        await manualStandardRepository.apply(plan, current)
                        attempt = {...attempt, phase: 'verify'}
                        if (sameSession()) client.setQueryData(standardKey, attempt)
                        saved = await manualStandardRepository.readSaved(plan, [], sameSession)
                        verified = true
                        if (sameSession()) client.setQueryData(standardKey, null)
                    } catch (error) {
                        const rejected =
                            attempt?.phase === 'writing' && isStandardWriteRejected(error)
                        if (attempt && sameSession())
                            client.setQueryData(
                                standardKey,
                                rejected ? null : {...attempt, phase: 'verify'},
                            )
                        throw new Error(
                            attempt && !rejected
                                ? 'Результат записи не подтверждён. Откройте маршрут и проверьте результат.'
                                : standardRouteErrorMessage(error),
                        )
                    } finally {
                        if (sameSession() && (!verified || !current())) {
                            void client.invalidateQueries({queryKey: listKey})
                            void client.invalidateQueries({
                                queryKey: queryKeys.dataImport.routes(uid),
                            })
                        }
                    }
                }
                if (!current()) return
                setCompletion({
                    kind: 'saved',
                    route: saved,
                    warnings: [],
                    openFunctionEditor: requested.emptyManual,
                    scope: requested.scope,
                })
                return
            }
            if (next.family === 'STD3300') {
                if (!fresh.synthesisSupported)
                    throw new Error('Создание маршрута СТД-3300 пока недоступно.')
                const fulcrumNo = 'fulcrumNo' in requested ? requested.fulcrumNo : undefined
                if (
                    fulcrumNo !== undefined &&
                    (!Number.isInteger(fulcrumNo) || fulcrumNo < 1 || fulcrumNo > 1000)
                )
                    throw new Error('Укажите целый номер опоры от 1 до 1000.')
                std3300Input = {
                    uid: next.uid,
                    modelId: next.modelId,
                    routeTypeId: next.routeTypeId,
                    name: next.name,
                    template: next.template,
                    groups:
                        fulcrumNo === undefined
                            ? next.groups
                            : (['Horz', 'Vert', 'Axial'] as const).map((direction) => ({
                                  fulcrumNo,
                                  direction,
                              })),
                    config: initialStd3300Config(),
                }
                existingIds = fresh.existingIds
                const saved = await creationRepository.create(std3300Input, current)
                if (!current()) return
                setCompletion({
                    kind: 'saved',
                    route: saved,
                    warnings: [],
                    scope: requested.scope,
                })
                return
            }
            if (!profile) throw new Error(unsupportedCreationProfile)
            const empty = emptyStd500Route(uid, next.routeTypeId)
            const base = {...empty, name: next.name, raw: {...empty.raw, name: next.name}}
            const preview = await standardPreviewRepository.generate(
                base,
                profile.kind,
                next.fulcrumNumbers,
            )
            if (!current()) return
            if (preview.name !== next.name) throw new Error('Маршрут создан с другим названием.')
            verifyCreationPreview(preview, next, profile)
            const saved = await routesRepository.save(preview, preview, fresh.capabilities, current)
            if (!current()) return
            setCompletion({
                kind: 'saved',
                route: saved,
                warnings: preview.warnings,
                scope: requested.scope,
            })
        } catch (error) {
            const reason = error instanceof Error ? error.message : 'Не удалось создать маршрут.'
            if (manualEntry && useSessionStore.getState().sessionId === requested.scope.sessionId)
                client.setQueryData<ManualCreationRecovery | null>(
                    recoveryKey,
                    error instanceof CreationUncertainError
                        ? {
                              ...manualEntry,
                              pending: false,
                              expectedId: error.routeId,
                              message: reason,
                          }
                        : null,
                )
            if (!current()) return
            setMessage(reason)
            if (error instanceof RouteSaveUncertainError)
                setRecovery({error, scope: requested.scope})
            if (error instanceof CreationUncertainError && std3300Input)
                setRecovery({
                    input: std3300Input,
                    existingIds,
                    scope: requested.scope,
                })
            toast.error('Не удалось создать маршрут', {description: reason})
        } finally {
            locked.current = false
            if (mounted.current) setSaving(false)
        }
    }
    const awaitingHeader = manualRecovery && !manualRecovery.pending ? manualRecovery : null
    const canReconcile =
        !!awaitingHeader ||
        (recovery?.scope.inputKey === scope.inputKey &&
            recovery.scope.sessionId === scope.sessionId)
    async function reconcile() {
        const expected = scope
        if (!canReconcile || locked.current || !isCurrent(expected)) return
        locked.current = true
        setSaving(true)
        try {
            const rows = await routesRepository.getRoutes(uid, () => isCurrent(expected))
            if (!isCurrent(expected)) return
            if (awaitingHeader) {
                const route = reconcileManualCreation(
                    rows,
                    awaitingHeader.input,
                    awaitingHeader.expectedId,
                )
                client.setQueryData<ManualCreationRecovery | null>(recoveryKey, null)
                if (awaitingHeader.standard) {
                    client.setQueryData(queryKeys.routesEditor.list(uid, false), rows)
                    close(route.id)
                    return
                }
                setCompletion({
                    kind: 'saved',
                    route,
                    warnings: [],
                    openFunctionEditor: context?.family === awaitingHeader.input.family,
                    scope: expected,
                })
                return
            }
            if (!recovery) return
            setCompletion({
                kind: 'saved',
                route:
                    'input' in recovery
                        ? reconcileStd3300Creation(rows, recovery.input, recovery.existingIds)
                        : reconcileNewRoute(rows, recovery.error),
                warnings: [],
                scope: expected,
            })
        } catch (error) {
            if (isCurrent(expected)) {
                const reason =
                    error instanceof Error ? error.message : 'Не удалось сверить маршрут.'
                setMessage(reason)
                toast.error('Не удалось проверить результат создания', {description: reason})
            }
        } finally {
            locked.current = false
            if (mounted.current) setSaving(false)
        }
    }
    return {
        ...source,
        typeId,
        selectType: (value: string) => {
            setChoice({preset: initialTypeId, value: Number(value)})
            setConfirmation(null)
            setMessage('')
        },
        confirmation: confirmation?.scope === scope ? confirmation : null,
        cancelConfirmation: () => !saving && setConfirmation(null),
        requestCreate,
        create: () => create(),
        manualCreate: () =>
            context?.family === 'STD3300'
                ? requestFirstFulcrum()
                : canCreateManualHeader
                  ? create('empty-header')
                  : create('manual'),
        canCreateManualHeader,
        selectFirstFulcrum: (value: number) =>
            setConfirmation((previous) => previous && {...previous, fulcrumNo: value}),
        canManual,
        saving,
        uncertain: !!recovery || !!manualRecovery,
        selectorDisabled: saving || !!recovery,
        reconcile: canReconcile ? reconcile : undefined,
        message: message || manualRecovery?.message || '',
    }
}
