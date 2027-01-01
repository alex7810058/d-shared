import {useQueryClient} from '@tanstack/react-query'
import type {Dispatch, SetStateAction} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {reconcileNewRoute, RouteSaveConflictError, RouteSaveUncertainError} from '../api/route-save'
import {routesRepository} from '../api/routes-repository'
import type {ManualCreationProtection} from '../model/legacy-creation'
import type {MeasureRoute} from '../model/types'
import {preserveEmptyRouteIdentity} from '../utils/standard-preview'
import {std500EmptySaveReason, validateDraft} from '../utils/validation'

type Setter<T> = Dispatch<SetStateAction<T>>
type Capabilities = Awaited<ReturnType<typeof routesRepository.getCapabilities>>
/** Записывает маршрут, отменяет правки и сверяет состояние с сервером. */
export function useRouteDraftPersistence({
    reason,
    formDirty,
    uncertain,
    std500,
    capabilities,
    isCurrentContext,
    creationProtection,
    base,
    draft,
    isLocked,
    setLocked,
    canSave,
    recovery,
    setSaving,
    setIdReplacements,
    setBase,
    setDraft,
    setStandardPreview,
    setRecovery,
    setRevision,
    setUncertain,
    setFormDirty,
    setWarnings,
}: {
    reason: string
    formDirty: boolean
    uncertain: boolean
    std500: boolean
    capabilities: {data: Capabilities | undefined}
    isCurrentContext: () => boolean
    creationProtection?: ManualCreationProtection
    base: MeasureRoute
    draft: MeasureRoute
    isLocked: () => boolean
    setLocked: (value: boolean) => void
    canSave: boolean
    recovery: RouteSaveUncertainError | null
    setSaving: Setter<boolean>
    setIdReplacements: Setter<Record<number, number>>
    setBase: Setter<MeasureRoute>
    setDraft: Setter<MeasureRoute>
    setStandardPreview: Setter<boolean>
    setRecovery: Setter<RouteSaveUncertainError | null>
    setRevision: Setter<number>
    setUncertain: Setter<boolean>
    setFormDirty: Setter<boolean>
    setWarnings: Setter<string[]>
}) {
    const queryClient = useQueryClient()
    function saveRestriction(source: MeasureRoute) {
        return (
            reason ||
            formDirty ||
            uncertain ||
            (std500 && !capabilities.data?.std500) ||
            (std500 && !source.items.length
                ? std500EmptySaveReason(source, capabilities.data)
                : validateDraft(source, capabilities.data))
        )
    }
    async function persistDraft(source: MeasureRoute, onValidated?: () => void) {
        if (saveRestriction(source) || !isCurrentContext()) return
        setSaving(true)
        try {
            if (creationProtection && base.id < 0) {
                await creationProtection.validate()
                if (!isCurrentContext()) return
            }
            onValidated?.()
            const activeDraft = {
                ...source,
                items: source.items.map((item) => (item.enabled ? item : {...item, enabled: true})),
            }
            const {savedItemIds, ...saved} = await routesRepository.save(
                base,
                activeDraft,
                capabilities.data,
                isCurrentContext,
            )
            if (!isCurrentContext()) return
            // Черновик и URL обновляются разными подписками; карта удерживает выбранную функцию между ними.
            setIdReplacements(savedItemIds)
            setBase(saved)
            setDraft(saved)
            setStandardPreview(false)
            setRecovery(null)
            setRevision((value) => value + 1)
            if (base.id > 0)
                queryClient.setQueryData<MeasureRoute[]>(
                    queryKeys.routesEditor.list(base.uid, false),
                    (rows) => rows?.map((row) => (row.id === saved.id ? saved : row)),
                )
            void queryClient.invalidateQueries({queryKey: queryKeys.dataImport.routes(base.uid)})
            toast.success('Маршрут сохранён.')
            return {...saved, savedItemIds}
        } catch (error) {
            if (!isCurrentContext()) return
            toast.error('Не удалось подтвердить сохранение маршрута', {
                description:
                    error instanceof Error ? error.message : 'Не удалось сохранить маршрут',
            })
            setRecovery(error instanceof RouteSaveUncertainError ? error : null)
            setUncertain(
                error instanceof RouteSaveUncertainError || error instanceof RouteSaveConflictError,
            )
        } finally {
            setSaving(false)
        }
    }
    async function saveDraft(source: MeasureRoute) {
        if (isLocked()) return
        setLocked(true)
        try {
            return await persistDraft(source)
        } finally {
            setLocked(false)
        }
    }
    async function save() {
        if (!canSave) return
        return saveDraft(draft)
    }
    function cancel() {
        if (isLocked()) return
        setStandardPreview(base.id < 0)
        setIdReplacements({})
        setDraft(base)
        setFormDirty(false)
        setWarnings([])
        setRevision((value) => value + 1)
    }
    async function reload() {
        if (isLocked()) return
        setLocked(true)
        setSaving(true)
        try {
            const rows = await routesRepository.getRoutes(base.uid)
            if (!isCurrentContext()) return
            const main = rows.filter((row) => row.routeTypeId === base.routeTypeId)
            const fetched =
                base.id < 0
                    ? recovery
                        ? reconcileNewRoute(rows, recovery)
                        : main.length === 1
                          ? main[0]
                          : undefined
                    : rows.find((row) => row.id === base.id)
            if (!fetched) throw new Error('Маршрут больше не найден')
            const latest = preserveEmptyRouteIdentity(fetched, {...draft, id: fetched.id})
            setBase(latest)
            setDraft(latest)
            setIdReplacements({})
            if (base.id > 0)
                queryClient.setQueryData<MeasureRoute[]>(
                    queryKeys.routesEditor.list(base.uid, false),
                    (rows) => rows?.map((row) => (row.id === latest.id ? latest : row)),
                )
            setUncertain(false)
            setRecovery(null)
            setStandardPreview(false)
            toast.success('Данные обновлены.')
            setRevision((value) => value + 1)
            return latest
        } catch (error) {
            toast.error('Ошибка загрузки', {
                description: error instanceof Error ? error.message : undefined,
            })
        } finally {
            setSaving(false)
            setLocked(false)
        }
    }
    return {persistDraft, saveDraft, save, cancel, reload}
}
