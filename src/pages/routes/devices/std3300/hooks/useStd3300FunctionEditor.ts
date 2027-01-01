import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useLayoutEffect, useRef, useState, type SetStateAction} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {EditorTarget} from '../../../model/editor-mutation'
import type {ConfigKind, MeasureRoute, RouteItem} from '../../../model/types'
import {resolveAggregateFulcrums} from '../../../utils/fulcrum-numbering'
import {
    acceptCopyVerificationMismatch,
    RouteCopyVerificationMismatch,
} from '../../../utils/route-copy-verification'
import {fingerprint, selectionAfterDelete, unwrap} from '../../../utils/utils'
import {
    Std3300DuplicateError,
    Std3300StaleError,
    Std3300UncertainError,
    std3300EditorRepository,
    type Std3300FunctionCommand,
    type Std3300FunctionPlan,
} from '../api/std3300-editor-repository'
import {std3300StandardGroupOccupied} from '../model/std3300-edit'
import {
    isConvertedStd3300Function,
    newStd3300MeasurementConfig,
    readStd3300FormFields,
    updateStd3300MeasurementConfig,
    type Std3300FormFields,
} from '../model/std3300-form'
import {std3300RouteUsedChannels} from '../model/std3300-names'
import {useStd3300MeasureStandard} from './useStd3300MeasureStandard'

type AddCommand = Extract<Std3300FunctionCommand, {action: 'add'}>
type Result = Awaited<ReturnType<typeof std3300EditorRepository.apply>>
type FunctionDraft = {base: MeasureRoute; fields: Map<number, Std3300FormFields>}
type EditCommand = Extract<Std3300FunctionCommand, {action: 'edit' | 'change-scalar-mode'}>

function routeWithoutFunction(route: MeasureRoute, itemId: number) {
    return fingerprint({
        ...route.raw,
        items: route.items.filter(({id}) => id !== itemId).map(({raw}) => raw),
    })
}

function functionEditCommand(item: RouteItem, fields: Std3300FormFields): EditCommand {
    if (
        [fields.warnLimit, fields.alarmLimit].some(
            (value) => value !== null && (!Number.isFinite(value) || value < 0),
        )
    )
        throw new Error('Уставки должны быть неотрицательными числами.')
    const previous = readStd3300FormFields(item)
    if (
        previous?.inputKind === 'Scalar' &&
        previous.mode !== fields.mode &&
        !isConvertedStd3300Function(unwrap(item.measurementConfig)?.body)
    )
        return {action: 'change-scalar-mode', itemId: item.id, mode: fields.mode}
    const raw = item.raw.measurementConfig
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw new Error('Параметры функции недоступны.')
    return {
        action: 'edit',
        itemId: item.id,
        measurementConfig: updateStd3300MeasurementConfig(raw, fields),
    }
}

/** Связывает команды СТД-3300 v5 с подтверждением, повторным чтением и навигацией. */
export function useStd3300FunctionEditor(
    route: MeasureRoute,
    item: RouteItem | null,
    page: RoutesPageModel,
    kind: ConfigKind | null,
    enabled: boolean,
    reason: string,
    externalActive = false,
    allowLocalEdit = false,
    fullStandardEnabled = enabled && !reason,
) {
    const queryClient = useQueryClient()
    const recoveryKey = queryKeys.routesEditor.std3300EditRecovery(route.uid, route.id)
    const {data: pendingRecovery} = useQuery<Std3300FunctionPlan | null>({
        queryKey: recoveryKey,
        queryFn: skipToken,
    })
    const verifyFullStandard =
        pendingRecovery?.command.action === 'replace-standard' &&
        pendingRecovery.command.scope.kind === 'route'
    const recovery =
        enabled || fullStandardEnabled || verifyFullStandard ? (pendingRecovery ?? null) : null
    const standard = useStd3300MeasureStandard(route, kind, fullStandardEnabled)
    const [mode, setMode] = useState<'view' | 'add'>('view')
    const [draft, setDraft] = useState<FunctionDraft | null>(null)
    const [formRevision, resetForm] = useState(0)
    const [fulcrums, setFulcrums] = useState<number[]>([])
    const [addContext, setAddContext] = useState<
        Pick<Std3300FormFields, 'fulcrumNo' | 'direction'> | undefined
    >()
    const [group, setGroup] = useState<{scope: 'fulcrum' | 'direction'; fulcrumNo: number} | null>(
        null,
    )
    const [dirty, setDirty] = useState(false)
    const [busy, setBusy] = useState(false)
    const [plan, setPlan] = useState<Std3300FunctionPlan | null>(null)
    const [collision, setCollision] = useState<AddCommand | null>(null)
    const [completion, setCompletion] = useState<Result | null>(null)
    const completed = useRef<Result | null>(null)
    const locked = useRef(false)
    const sessionId = useSessionStore((state) => state.sessionId)
    const current = () => !!sessionId && useSessionStore.getState().sessionId === sessionId
    const editScope = useRef<symbol | null>(null)
    useLayoutEffect(() => {
        editScope.current = enabled && !reason && !externalActive ? Symbol() : null
        return () => {
            editScope.current = null
        }
    }, [enabled, reason, externalActive, sessionId])
    const standardScope = useRef<symbol | null>(null)
    useLayoutEffect(() => {
        standardScope.current = fullStandardEnabled && !externalActive ? Symbol() : null
        return () => {
            standardScope.current = null
        }
    }, [fullStandardEnabled, externalActive, sessionId, route.uid, route.id])
    const formPending = dirty || !!plan || !!collision || !!group || standard.confirm
    useRouteProtection(
        page.routeNavigation,
        !!draft || !!standard.draft || formPending,
        busy,
        !!plan || !!collision || !!group || standard.confirm,
        busy,
        (enabled || standard.confirm || standard.applying || verifyFullStandard) && !externalActive,
    )

    useEffect(() => {
        if (
            busy ||
            !completion ||
            completed.current === completion ||
            page.sessionId !== useSessionStore.getState().sessionId
        )
            return
        completed.current = completion
        if (completion.route) page.acceptSaved(completion.route, completion.functionId)
        else void page.acceptDeleted(route)
        void queryClient.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
    }, [busy, completion, page, queryClient, route])

    async function work(action: () => Promise<void>) {
        if (locked.current || !current()) return
        locked.current = true
        setBusy(true)
        try {
            await action()
        } catch (error) {
            if (!current()) return
            toast.error(
                error instanceof Error ? error.message : 'Не удалось выполнить операцию СТД-3300.',
            )
        } finally {
            locked.current = false
            setBusy(false)
        }
    }

    async function prepare(command: Std3300FunctionCommand) {
        if (reason || externalActive || queryClient.getQueryData(recoveryKey)) return
        await work(async () => {
            let next: Std3300FunctionPlan
            try {
                next = await std3300EditorRepository.plan(route, command)
            } catch (error) {
                if (error instanceof Std3300DuplicateError && command.action === 'add') {
                    if (current()) setCollision(command)
                    return
                }
                if (error instanceof Std3300StaleError && current()) {
                    setCollision(null)
                    await page.routes.refetch()
                    setDirty(false)
                    setMode('view')
                }
                throw error
            }
            if (!current()) return
            setCollision(null)
            setGroup(null)
            if (next.routeRemovalOnEmpty) setPlan(next)
            else await applyPlan(next)
        })
    }

    async function applyPlan(
        candidate: Std3300FunctionPlan,
        verifyOnly = false,
        currentOperation = current,
    ) {
        try {
            const result = verifyOnly
                ? await std3300EditorRepository.reconcile(candidate, current)
                : await std3300EditorRepository.apply(candidate, currentOperation)
            if (!current()) return
            queryClient.setQueryData(recoveryKey, null)
            setPlan(null)
            if (candidate.command.action === 'replace-standard') standard.setDraft(null)
            if (verifyOnly && draft && result.route && 'itemId' in candidate.command)
                acceptDraftResult(result.route, candidate.command.itemId)
            else if (candidate.command.action === 'delete' && result.route)
                setCompletion({
                    ...result,
                    functionId: selectionAfterDelete(
                        candidate.base.items,
                        candidate.command.itemId,
                    ),
                })
            else setCompletion(result)
            setDirty(false)
            setMode('view')
            if (result.historyUnconfirmed)
                toast.warning(
                    'Результат удаления подтверждён не полностью. Обратитесь к администратору.',
                )
            else toast.success('Изменение маршрута сохранено.')
        } catch (error) {
            if (!current()) return
            setPlan(null)
            if (error instanceof RouteCopyVerificationMismatch) {
                await acceptCopyVerificationMismatch(queryClient, candidate.base, error, current)
                if (current()) {
                    queryClient.setQueryData(recoveryKey, null)
                    standard.setDraft(null)
                    setDirty(false)
                    setMode('view')
                }
                throw error
            }
            if (error instanceof Std3300UncertainError)
                queryClient.setQueryData(recoveryKey, candidate)
            if (error instanceof Std3300StaleError) {
                if (candidate.command.action === 'replace-standard') standard.setDraft(null)
                await page.routes.refetch()
                setDirty(false)
                setMode('view')
            }
            throw error
        }
    }

    async function finish(candidate: Std3300FunctionPlan, verifyOnly = false) {
        if (!verifyOnly && (reason || externalActive || queryClient.getQueryData(recoveryKey)))
            return
        const scope = editScope.current
        const currentOperation =
            candidate.command.action === 'replace-standard' && !verifyOnly
                ? () => !!scope && current() && editScope.current === scope
                : current
        await work(() => applyPlan(candidate, verifyOnly, currentOperation))
    }

    function submit(fields: Std3300FormFields) {
        if (
            mode === 'add' &&
            kind &&
            Number.isInteger(fields.fulcrumNo) &&
            fields.fulcrumNo >= 1 &&
            fields.fulcrumNo <= 1000
        )
            return prepare({
                action: 'add',
                measurementConfig: newStd3300MeasurementConfig(fields, kind),
            })
    }

    function editFields(fields: Std3300FormFields) {
        if (
            !item ||
            (reason && !allowLocalEdit) ||
            busy ||
            recovery ||
            externalActive ||
            !!standard.draft ||
            formPending
        )
            return
        const original = readStd3300FormFields(item)
        if (!original) return
        setDraft((previous) => {
            const changes = new Map(previous?.fields)
            if (fingerprint(original) === fingerprint(fields)) changes.delete(item.id)
            else changes.set(item.id, fields)
            return changes.size ? {base: previous?.base ?? route, fields: changes} : null
        })
    }

    function acceptDraftResult(saved: MeasureRoute, itemId: number) {
        setDraft((previous) => {
            if (!previous) return null
            const remaining = new Map(previous.fields)
            remaining.delete(itemId)
            return remaining.size ? {base: saved, fields: remaining} : null
        })
        setCompletion({route: saved, functionId: item?.id ?? null})
    }

    function acceptKindChange(
        typeSaved: MeasureRoute,
        saved: MeasureRoute,
        itemId: number,
        pending?: Std3300FormFields,
    ) {
        setDraft((previous) => {
            const remaining = new Map(previous?.fields)
            remaining.delete(itemId)
            const base =
                previous &&
                remaining.size &&
                routeWithoutFunction(previous.base, itemId) !==
                    routeWithoutFunction(typeSaved, itemId)
                    ? previous.base
                    : saved
            if (pending) remaining.set(itemId, pending)
            return remaining.size ? {base, fields: remaining} : null
        })
    }

    const draftSaveBlocked =
        !(draft || standard.draft) ||
        !!reason ||
        busy ||
        !!recovery ||
        externalActive ||
        formPending
    async function saveDraft() {
        const scope = editScope.current
        if (!scope || draftSaveBlocked) return
        if (standard.draft) return finish(standard.draft)
        if (!draft) return
        const stillEditing = () => current() && editScope.current === scope
        await work(async () => {
            let base = draft.base
            if (fingerprint(base.raw) !== fingerprint(route.raw))
                throw new Error(
                    'Сохранённая версия маршрута изменилась. Отмените черновик и проверьте актуальные данные.',
                )
            const commands = Array.from(draft.fields, ([id, fields]) => {
                const target = base.items.find((row) => row.id === id)
                if (!target) throw new Error('Функция больше недоступна.')
                return functionEditCommand(target, fields)
            })
            // Проверяем все правки до первой записи. Дальше пересчитываем план по прочитанному маршруту.
            await Promise.all(
                commands.map((command) => std3300EditorRepository.plan(base, command)),
            )
            let savedCount = 0
            for (const command of commands) {
                if (!stillEditing()) return
                try {
                    const next = await std3300EditorRepository.plan(base, command)
                    if (!stillEditing()) return
                    const result = await std3300EditorRepository.apply(next, stillEditing)
                    if (!stillEditing()) return
                    if (!result.route) throw new Error('Не удалось получить сохранённый маршрут.')
                    base = result.route
                    savedCount++
                    acceptDraftResult(base, command.itemId)
                } catch (error) {
                    if (current() && error instanceof Std3300UncertainError)
                        queryClient.setQueryData(recoveryKey, error.plan)
                    if (!stillEditing()) return
                    const message =
                        error instanceof Error ? error.message : 'Не удалось сохранить маршрут.'
                    throw savedCount
                        ? new Error(
                              `Подтверждено сохранение ${savedCount} из ${commands.length} функций. ${message}`,
                          )
                        : error
                }
            }
            if (stillEditing()) toast.success('Маршрут сохранён.')
        })
    }

    const editorBusy =
        externalActive ||
        busy ||
        !!recovery ||
        mode !== 'view' ||
        !!plan ||
        !!group ||
        !!draft ||
        !!standard.draft ||
        standard.confirm
    const standardBlocked = !fullStandardEnabled || editorBusy
    const operationBlocked = !enabled || editorBusy
    const blocked = operationBlocked || !!reason
    function remove(target: Exclude<EditorTarget, {kind: 'route'}>) {
        if (blocked || !route.items.length) return
        if (target.kind === 'item') return prepare({action: 'delete', itemId: target.itemId})
        if (target.kind === 'fulcrum')
            return prepare({action: 'delete-fulcrum', fulcrumNo: target.fulcrumNo})
        if (
            target.direction === 'Vert' ||
            target.direction === 'Horz' ||
            target.direction === 'Axial'
        )
            return prepare({
                action: 'delete-direction',
                fulcrumNo: target.fulcrumNo,
                direction: target.direction,
            })
    }

    async function startAdd(target: EditorTarget = {kind: 'route'}) {
        if (blocked || !kind) return
        if (target.kind === 'direction') {
            setAddContext({fulcrumNo: target.fulcrumNo, direction: target.direction})
            setFulcrums([target.fulcrumNo])
            setMode('add')
            return
        }
        if (target.kind === 'fulcrum') {
            setGroup({scope: 'direction', fulcrumNo: target.fulcrumNo})
            return
        }
        await work(async () => {
            const numbers = await diezApi.request(
                {iface: apiIfaces.unit, method: apiMethods.getList, where: `id = ${route.uid}`},
                (data) => resolveAggregateFulcrums(data, route.uid).fulcrumNumbers,
            )
            if (current()) {
                setFulcrums(numbers)
                setGroup({scope: 'fulcrum', fulcrumNo: numbers[0] ?? 1})
            }
        })
    }

    function confirmPlan() {
        if (!plan || busy || reason || externalActive) return
        if (plan.command.action !== 'replace-standard') return finish(plan)
        standard.setDraft(plan)
        setPlan(null)
    }

    async function submitGroup(fulcrumNo: number, direction: Std3300FormFields['direction']) {
        if (!group || !kind || reason || externalActive || recovery) return
        const scope =
            group.scope === 'direction'
                ? {kind: 'direction' as const, fulcrumNo: group.fulcrumNo, direction}
                : {kind: 'fulcrum' as const, fulcrumNo}
        if (standard.available && std3300StandardGroupOccupied(route, scope)) {
            return work(async () => {
                const next = await std3300EditorRepository.plan(route, {
                    action: 'replace-standard',
                    kind,
                    scope,
                })
                if (!current()) return
                setGroup(null)
                setPlan(next)
            })
        }
        return prepare({
            action: 'add-group',
            kind,
            fulcrumNo: scope.fulcrumNo,
            ...(scope.kind === 'direction' ? {direction} : {}),
        })
    }

    async function applyStandardConfirmed() {
        const scope = standardScope.current
        if (!scope || busy) return
        const currentOperation = () => current() && standardScope.current === scope
        await standard.apply(work, currentOperation, (plan, isCurrent) =>
            applyPlan(plan, false, isCurrent),
        )
    }

    return {
        mode,
        formRevision,
        draftFields: item ? draft?.fields.get(item.id) : undefined,
        hasDraft: !!draft || !!standard.draft,
        standardPreview: standard.preview,
        standardAvailable: standard.available,
        standardBlocked,
        applyingStandard: standard.applying,
        confirmStandard: standard.confirm,
        setConfirmStandard: (open: SetStateAction<boolean>) =>
            standard.setConfirm(open, standardBlocked, busy),
        applyStandardConfirmed,
        draftSaveBlocked,
        saveDraft,
        discardDraft: () => {
            if (recovery) return
            standard.setDraft(null)
            setDraft(null)
            resetForm((revision) => revision + 1)
        },
        editFields,
        acceptKindChange,
        draftFieldsLocked:
            busy ||
            !!recovery ||
            externalActive ||
            !!plan ||
            !!group ||
            !!standard.draft ||
            standard.confirm,
        fulcrums,
        usedChannels: std3300RouteUsedChannels(route),
        routeItems: route.items,
        addContext,
        group,
        busy,
        blocked,
        confirmationBlocked: busy || (!!plan && !!reason) || externalActive,
        plan,
        recovery,
        collision,
        canEdit: !!item && !!unwrap(item.measurementConfig) && !!readStd3300FormFields(item),
        setDirty,
        startAdd,
        cancelGroup: () => setGroup(null),
        submitGroup,
        cancelEdit: () => {
            setDirty(false)
            setMode('view')
        },
        submit,
        remove,
        resolveCollision: (collisionDecision: 'replace' | 'allow-duplicate') =>
            collision && prepare({...collision, collisionDecision}),
        cancelCollision: () => setCollision(null),
        cancelPlan: () => setPlan(null),
        confirm: confirmPlan,
        verify: () => recovery && finish(recovery, true),
    }
}
