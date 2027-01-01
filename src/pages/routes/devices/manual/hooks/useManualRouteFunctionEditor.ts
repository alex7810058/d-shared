import {useQueryClient} from '@tanstack/react-query'
import {useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {EditorTarget, Std500Direction} from '../../../model/editor-mutation'
import type {JsonObject, MeasureRoute, RouteItem} from '../../../model/types'
import type {RouteGroup} from '../../../utils/route-tree-actions'
import {fingerprint, selectionAfterDelete} from '../../../utils/utils'
import {
    RouteFunctionCollisionError,
    isRouteFunctionGroupPaste,
    routeFunctionEditorRepository,
    type RouteFunctionCollisionAction,
    type RouteFunctionDeviceCode,
    type RouteFunctionGroupPaste,
    type RouteFunctionMutation,
    type RouteFunctionPlan,
} from '../api/route-function-editor-repository'
import {
    canPasteManualGroup,
    getManualGroupItems,
    verifyManualPastePlan,
} from '../utils/manual-group-paste'
import {useManualGroupClipboard} from './useManualGroupClipboard'
import {useManualRouteFunctionAdd} from './useManualRouteFunctionAdd'
import {useManualRouteFunctionPersistence} from './useManualRouteFunctionPersistence'

type Add = Extract<RouteFunctionMutation, {action: 'add'}>
export type ManualRouteAddContext = Pick<
    Extract<EditorTarget, {kind: 'direction'}>,
    'fulcrumNo' | 'direction'
>
export type ManualTreeCommand =
    | {target: EditorTarget; action: 'add'}
    | {target: RouteGroup; action: 'delete' | 'copy' | 'paste'}
    | {kind: RouteGroup['kind']; action: 'choose-paste-target'}
export type ManualRouteContextRequest = ManualTreeCommand & {version: number}
export interface ManualRouteStatus {
    dirty: boolean
    pending: boolean
    namePreviews?: ReadonlyMap<number, string>
}
type Scoped<T> = {scope: symbol; value: T}
type Draft<Fields> = {base: MeasureRoute; fields: Map<number, Fields>}
type AddForm = {identity: string; fulcrums: number[]; context?: ManualRouteAddContext}
type Completion = {
    route: MeasureRoute | null
    functionId: number | null
    preserveSelection?: boolean
    preserveLocation?: boolean
}
type PendingCollision = {mutation: Add | RouteFunctionGroupPaste; sourceFingerprint?: string}

export interface ManualRouteFunctionProfile<Fields> {
    code: RouteFunctionDeviceCode
    label: string
    newItem: (fields: Fields, unitId: string) => JsonObject
    updateItem: (item: JsonObject, fields: Fields) => JsonObject
    previewDraftName?: (fields: Fields) => string | null
}

/** Хранит черновик функций и последовательно сохраняет отдельные записи G3.C2. */
export function useManualRouteFunctionEditor<Fields extends {fulcrumNo: number}>(
    route: MeasureRoute,
    item: RouteItem | null,
    page: RoutesPageModel,
    profile: ManualRouteFunctionProfile<Fields>,
    {
        request,
        onConsumed,
        reason,
        scopeKey,
        allowLocalEdit,
        conversionActive,
    }: {
        request?: ManualRouteContextRequest
        onConsumed?: (version: number) => void
        reason: string
        scopeKey: string
        allowLocalEdit: boolean
        conversionActive: boolean
    },
) {
    const [operation, setOperation] = useState(() => ({key: scopeKey, reason, token: Symbol()}))
    if (operation.key !== scopeKey || operation.reason !== reason)
        setOperation({key: scopeKey, reason, token: Symbol()})
    const scope = operation.token
    const activeScope = useRef<symbol | null>(null)
    const [addForm, setAddForm] = useState<Scoped<AddForm>>()
    const [addDirty, setAddDirty] = useState(false)
    const [draft, setDraft] = useState<Draft<Fields> | null>(null)
    const [formRevision, resetForm] = useState(0)
    const [busy, setBusy] = useState(false)
    const queryClient = useQueryClient()
    const [pendingCollision, setCollision] = useState<Scoped<PendingCollision> | null>(null)
    const clipboard = useManualGroupClipboard(route.uid, profile.code)
    const [targetPicker, setTargetPicker] = useState<Scoped<RouteGroup['kind']> | null>(null)
    const [completion, setCompletion] = useState<Completion | null>(null)
    const completed = useRef(completion)
    const locked = useRef(false)
    const sessionId = useSessionStore((state) => state.sessionId)
    useLayoutEffect(() => {
        activeScope.current = scope
        return () => {
            activeScope.current = null
        }
    }, [scope])
    const sameSession = () => !!sessionId && useSessionStore.getState().sessionId === sessionId
    const current = () => activeScope.current === scope && !reason && sameSession()
    const {readSource, previewEdit, writePlan, recovery} = useManualRouteFunctionPersistence({
        route,
        page,
        profile,
        current,
        sameSession,
        sessionId,
        clearCompletion: () => setCompletion(null),
    })
    const add = addForm?.scope === scope ? addForm.value : null
    const collision = pendingCollision?.scope === scope ? pendingCollision.value : null
    const chooseTarget = targetPicker?.scope === scope ? targetPicker.value : undefined
    const dirty = !!draft || (!!add && addDirty)
    const fieldsLocked = busy || !!recovery || !!collision || !!chooseTarget || conversionActive
    const blocked = !!reason || fieldsLocked || !!draft || !!add
    const canSave = !reason && !fieldsLocked && (!!draft || !!add)
    const canCancel = !busy && !collision && (!!draft || !!add)

    useRouteProtection(
        page.routeNavigation,
        dirty || !!collision || !!chooseTarget,
        busy,
        !!collision || !!chooseTarget,
        busy,
        !conversionActive,
    )
    const acceptCompletion = useEffectEvent(() => {
        if (busy || !completion || completed.current === completion || !sameSession()) return
        completed.current = completion
        if (completion.route) {
            const selected = completion.preserveSelection
                ? (completion.route.items.find(({id}) => id === item?.id)?.id ?? null)
                : completion.functionId
            page.acceptSaved(completion.route, selected, completion.preserveLocation)
        } else void page.acceptDeleted(route)
        void queryClient.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
    })
    useEffect(() => {
        acceptCompletion()
    }, [busy, completion])

    async function work(action: () => Promise<void>) {
        if (locked.current || !current()) return
        locked.current = true
        setBusy(true)
        try {
            await action()
        } catch (error) {
            if (current())
                toast.error(
                    error instanceof Error
                        ? error.message
                        : `Не удалось выполнить операцию для ${profile.label}.`,
                )
        } finally {
            setBusy(false)
            locked.current = false
        }
    }

    const {startAdd} = useManualRouteFunctionAdd({
        route,
        scope,
        current,
        blocked,
        work,
        request: request?.action === 'add' ? request : undefined,
        onConsumed,
        setAddDirty,
        setAddForm,
    })

    async function prepare(mutation: RouteFunctionMutation, collisionSourceFingerprint?: string) {
        const groupPaste = isRouteFunctionGroupPaste(mutation)
        if (groupPaste) setCollision(null)
        const source = groupPaste ? await readSource(route) : null
        if (groupPaste && (!source || !current())) return
        if (collisionSourceFingerprint && fingerprint(source) !== collisionSourceFingerprint)
            throw new Error('Группа назначения изменилась. Выберите способ вставки заново.')
        let next: RouteFunctionPlan
        try {
            next = await routeFunctionEditorRepository.preview(
                route,
                profile.code,
                mutation,
                current,
            )
        } catch (error) {
            if (
                !(error instanceof RouteFunctionCollisionError) ||
                (mutation.action !== 'add' && !groupPaste)
            )
                throw error
            if (current())
                setCollision({
                    scope,
                    value: {mutation, sourceFingerprint: source ? fingerprint(source) : undefined},
                })
            return
        }
        if (!current()) return
        const checked = await readSource(route)
        if (!checked || !current()) return
        if (groupPaste && source) {
            if (fingerprint(checked) !== fingerprint(source))
                throw new Error('Маршрут изменился. Обновите данные.')
            verifyManualPastePlan(source, next, mutation)
        }
        setCollision(null)
        await persist(next)
    }

    function pasteGroup(target: RouteGroup) {
        const clipboardItems = clipboard.read(target.kind)
        if (
            !clipboard.kinds.includes(target.kind) ||
            !canPasteManualGroup(route.items, profile.code)
        )
            return
        const {fulcrumNo} = target
        void work(() =>
            prepare(
                target.kind === 'fulcrum'
                    ? {action: 'paste-fulcrum', fulcrumNo, clipboardItems}
                    : {
                          action: 'paste-direction',
                          fulcrumNo,
                          direction: target.direction,
                          clipboardItems,
                      },
            ),
        )
    }

    const handleGroupRequest = useEffectEvent(
        (command: Exclude<ManualRouteContextRequest, {action: 'add'}>) => {
            if (blocked) return
            if (command.action === 'choose-paste-target') {
                if (
                    clipboard.kinds.includes(command.kind) &&
                    canPasteManualGroup(route.items, profile.code)
                )
                    setTargetPicker({scope, value: command.kind})
                return
            }
            const {target} = command
            if (command.action === 'paste') {
                pasteGroup(target)
                return
            }
            void work(async () => {
                const raw = await readSource(route)
                if (!raw || !current()) return
                const selected = getManualGroupItems(raw.items, target)
                if (command.action === 'copy') {
                    if (!selected.length) throw new Error('В выбранной группе нет функций.')
                    clipboard.copy(target.kind, selected)
                    if (!canPasteManualGroup(selected, profile.code, true))
                        toast.warning('Формат функций в буфере не поддерживает вставку.')
                    return
                }
                const mutation: RouteFunctionMutation =
                    target.kind === 'fulcrum'
                        ? {action: 'delete-fulcrum', fulcrumNo: target.fulcrumNo}
                        : {
                              action: 'delete-direction',
                              fulcrumNo: target.fulcrumNo,
                              direction: target.direction,
                          }
                const plan = await routeFunctionEditorRepository.preview(
                    route,
                    profile.code,
                    mutation,
                    current,
                )
                if (!current()) return
                const selectedIds = selected.map((row) => row.id).sort((a, b) => a - b)
                if (
                    !selectedIds.length ||
                    fingerprint(selectedIds) !==
                        fingerprint([...plan.removedItemIds].sort((a, b) => a - b)) ||
                    fingerprint(raw.items.filter((row) => !selectedIds.includes(row.id))) !==
                        fingerprint(plan.plannedMeasureRoute.items)
                )
                    throw new Error(
                        'Состав маршрута изменился. Обновите данные и повторите удаление.',
                    )
                const actual = await routeFunctionEditorRepository.read(
                    route.uid,
                    route.id,
                    current,
                )
                if (!current()) return
                if (fingerprint(actual) !== fingerprint(raw))
                    throw new Error('Маршрут изменился. Обновите данные.')
                await persist(plan)
            })
        },
    )
    const consumedGroupRequest = useRef<number | null>(null)
    useEffect(() => {
        if (
            !request ||
            request.action === 'add' ||
            consumedGroupRequest.current === request.version
        )
            return
        consumedGroupRequest.current = request.version
        onConsumed?.(request.version)
        handleGroupRequest(request)
    }, [request, onConsumed])

    async function submit(fields: Fields) {
        if (!add || !canSave) return
        await work(async () => {
            if (!(await readSource(route))) return
            if (!Number.isSafeInteger(fields.fulcrumNo) || fields.fulcrumNo < 1)
                throw new Error('Введите положительный целый номер опоры.')
            await prepare({action: 'add', item: profile.newItem(fields, add.identity)})
        })
    }

    function editFields(fields: Fields, initial: Fields) {
        if (!item || add || fieldsLocked || (reason && !allowLocalEdit) || locked.current) return
        setDraft((previous) => {
            const edits = new Map(previous?.fields)
            if (fingerprint(initial) === fingerprint(fields)) edits.delete(item.id)
            else edits.set(item.id, fields)
            return edits.size ? {base: previous?.base ?? route, fields: edits} : null
        })
    }

    async function saveDraft() {
        if (!draft || !canSave) return
        await work(async () => {
            if (fingerprint(draft.base) !== fingerprint(route))
                throw new Error(
                    'Сохранённая версия маршрута изменилась. Отмените черновик и проверьте актуальные данные.',
                )
            const raw = await readSource(draft.base)
            const first = draft.fields.entries().next().value
            if (!raw || !first) return
            const next = await previewEdit(raw, ...first)
            if (next && current()) await persist(next)
        })
    }

    function acceptDraftResult(saved: MeasureRoute, id: number) {
        setDraft((previous) => {
            if (!previous) return null
            const remaining = new Map(previous.fields)
            remaining.delete(id)
            return remaining.size ? {base: saved, fields: remaining} : null
        })
        setCompletion({route: saved, functionId: null, preserveSelection: true})
    }

    async function persist(candidate: RouteFunctionPlan, verifyOnly = false) {
        const notification = toast.loading(
            verifyOnly ? 'Проверка сохранения…' : 'Сохранение маршрута…',
        )
        let completed = 0
        const edit = candidate.mutation.action === 'edit' ? candidate.mutation : null
        const remaining = edit && !verifyOnly && draft ? Array.from(draft.fields) : []
        const total = remaining.length || 1
        try {
            const result = await writePlan(candidate, verifyOnly)
            if (!result) return
            if (edit && result.saved && result.raw) {
                let base = result.raw
                completed++
                acceptDraftResult(result.saved, edit.itemId)
                for (const [id, fields] of remaining) {
                    if (id === edit.itemId) continue
                    if (!current()) return
                    const next = await previewEdit(base, id, fields)
                    if (!next) return
                    const saved = await writePlan(next, false)
                    if (!saved?.saved || !saved.raw) return
                    completed++
                    base = saved.raw
                    acceptDraftResult(saved.saved, id)
                }
            } else {
                setAddForm(undefined)
                setAddDirty(false)
                const groupPaste = isRouteFunctionGroupPaste(candidate.mutation)
                setCompletion({
                    route: result.saved,
                    functionId:
                        candidate.mutation.action === 'delete'
                            ? selectionAfterDelete(route.items, candidate.mutation.itemId)
                            : result.functionId,
                    preserveSelection: groupPaste,
                    preserveLocation: groupPaste,
                })
            }
            if (current()) {
                if (result.historyUnconfirmed)
                    toast.warning(
                        'Результат удаления подтверждён не полностью. Обратитесь к администратору.',
                    )
                else toast.success(result.saved ? 'Маршрут сохранён.' : 'Маршрут удалён.')
            }
        } catch (error) {
            if (completed > 0 && current())
                throw new Error(
                    `Подтверждено сохранение ${completed} из ${total} функций. ${error instanceof Error ? error.message : 'Не удалось сохранить остальные функции.'}`,
                    {cause: error},
                )
            throw error
        } finally {
            toast.dismiss(notification)
        }
    }

    const namePreviews = useMemo(() => {
        if (!draft || !profile.previewDraftName) return undefined
        const names = new Map<number, string>()
        for (const [itemId, fields] of draft.fields) {
            const name = profile.previewDraftName(fields)
            if (name) names.set(itemId, name)
        }
        return names.size ? names : undefined
    }, [draft, profile])

    return {
        adding: !!add,
        dirty,
        namePreviews,
        draftFields: item && draft ? draft.fields.get(item.id) : undefined,
        formRevision,
        blocked,
        canSave,
        canCancel,
        fieldsLocked,
        busy,
        recovery,
        collision: collision?.mutation,
        chooseTarget,
        cancelTarget: () => !busy && setTargetPicker(null),
        pasteToTarget: (fulcrumNo: number, direction: Std500Direction) => {
            if (!chooseTarget || busy || recovery || collision || conversionActive) return
            setTargetPicker(null)
            pasteGroup(
                chooseTarget === 'fulcrum'
                    ? {kind: 'fulcrum', fulcrumNo}
                    : {kind: 'direction', fulcrumNo, direction},
            )
        },
        fulcrums: add?.fulcrums ?? [],
        addIdentity: add?.identity,
        addContext: add?.context,
        setAddDirty,
        editFields,
        startAdd,
        saveDraft,
        cancelEdit: () => {
            setAddForm(undefined)
            setAddDirty(false)
            setDraft(null)
            resetForm((revision) => revision + 1)
        },
        submit,
        remove: () => !blocked && item && work(() => prepare({action: 'delete', itemId: item.id})),
        resolveCollision: (action: RouteFunctionCollisionAction) =>
            collision &&
            work(() =>
                prepare(
                    {...collision.mutation, collisionAction: action},
                    collision.sourceFingerprint,
                ),
            ),
        cancelCollision: () => setCollision(null),
        verify: () => recovery && work(() => persist(recovery, true)),
    }
}
