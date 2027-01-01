import {useQuery} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {RouteSaveUncertainError} from '../api/route-save'
import {routesRepository} from '../api/routes-repository'
import {standardPreviewRepository} from '../api/standard-preview-repository'
import {useRouteDraftMutation} from '../devices/std500/hooks/useRouteDraftMutation'
import type {ManualCreationProtection} from '../model/legacy-creation'
import type {MeasureRoute, RouteItem} from '../model/types'
import {creationProfile, verifyCreationPreview} from '../utils/legacy-creation-capabilities'
import {preserveEmptyRouteIdentity} from '../utils/standard-preview'
import {deviceTypes, fingerprint, readOnlyReason} from '../utils/utils'
import {std500EmptySaveReason, validateDraft} from '../utils/validation'
import {useRouteDraftPersistence} from './useRouteDraftPersistence'

/** Управляет черновиком, защитой переходов и подтверждением серверного сохранения. */
export function useRouteDraft(
    route: MeasureRoute,
    mainRoute: boolean,
    analyzerMismatch: boolean,
    creationProtection?: ManualCreationProtection,
    conversionReason = '',
) {
    const sessionId = useSessionStore((state) => state.sessionId)
    const mounted = useRef(false)
    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    const isCurrentContext = () =>
        !!sessionId &&
        useSessionStore.getState().sessionId === sessionId &&
        (!creationProtection || (mounted.current && creationProtection.current()))
    const [base, setBase] = useState(route)
    const [observedRoute, setObservedRoute] = useState(route)
    const [draft, setDraft] = useState(route)
    const [saving, setSaving] = useState(false)
    const [applyingStandard, setApplyingStandard] = useState(false)
    const [mutating, setMutating] = useState(false)
    const [formDirty, setFormDirty] = useState(false)
    const [warnings, setWarnings] = useState<string[]>([])
    const [standardPreview, setStandardPreview] = useState(route.id < 0)
    const [uncertain, setUncertain] = useState(false)
    const [recovery, setRecovery] = useState<RouteSaveUncertainError | null>(null)
    const [revision, setRevision] = useState(0)
    const [idReplacements, setIdReplacements] = useState<Record<number, number>>({})
    const locked = useRef(false)
    const dirty = draft !== base && fingerprint(draft) !== fingerprint(base)
    const std500 =
        standardPreview ||
        route.editorAggregateIdentity !== undefined ||
        route.raw.targetDeviceTypeCode === 21 ||
        (mainRoute && draft.items.length === 0 && route.raw.targetDeviceTypeCode == null) ||
        deviceTypes(route).includes('STD500') ||
        deviceTypes(draft).includes('STD500')
    const capabilities = useQuery({
        queryKey: queryKeys.routesEditor.std500Capabilities,
        queryFn: () => routesRepository.getCapabilities(),
        enabled: std500,
        retry: false,
    })
    const manualProfile =
        creationProtection && creationProfile(creationProtection.context, capabilities.data)
    const routeKind =
        draft.id < 0
            ? manualProfile?.kind
            : std500
              ? capabilities.data?.routeKinds?.find(
                    (entry) => entry.routeTypeId === draft.routeTypeId,
                )?.kind
              : mainRoute
                ? 'MAIN'
                : undefined
    if (route !== observedRoute) {
        setObservedRoute(route)
        const next = preserveEmptyRouteIdentity(route, base)
        if (
            !dirty &&
            !formDirty &&
            !saving &&
            !applyingStandard &&
            !mutating &&
            fingerprint(next) !== fingerprint(base)
        ) {
            setBase(next)
            setDraft(next)
            setRevision((value) => value + 1)
        }
    }
    const routeRestriction =
        conversionReason ||
        (analyzerMismatch ? 'Маршрут создан для другого прибора.' : '') ||
        (std500 && deviceTypes(draft).some((type) => type !== 'STD500')
            ? 'Маршрут содержит функции разных приборов. Редактор СТД-500 не может их преобразовать.'
            : '') ||
        readOnlyReason(draft)
    const canRetryCapabilities = std500 && !routeRestriction && capabilities.isError
    // Загрузка целого маршрута использует отдельный контракт и не редактирует старые функции.
    const canReplaceWorkingBase =
        std500 &&
        base.id > 0 &&
        routeKind !== undefined &&
        capabilities.data?.workingBaseExactCopySupported === true &&
        !conversionReason &&
        !analyzerMismatch &&
        !dirty &&
        !formDirty &&
        !saving &&
        !mutating &&
        !applyingStandard &&
        !uncertain
    const reason =
        routeRestriction ||
        (std500
            ? canRetryCapabilities
                ? 'Не удалось проверить возможности редактора СТД-500. Повторите проверку.'
                : capabilities.isPending
                  ? 'Проверяем возможности редактора СТД-500…'
                  : !routeKind
                    ? 'Этот вид маршрута пока недоступен для СТД-500.'
                    : !capabilities.data?.mutationSupported
                      ? 'Не удалось проверить доступность редактирования СТД-500.'
                      : ''
            : '')
    function updateItem(next: RouteItem) {
        if (locked.current) return
        setDraft((current) => ({
            ...current,
            items: current.items.map((item) => (item.id === next.id ? next : item)),
        }))
    }
    const validation =
        std500 && !draft.items.length
            ? std500EmptySaveReason(draft, capabilities.data)
            : validateDraft(draft, capabilities.data)
    const canSave =
        !reason &&
        !formDirty &&
        !uncertain &&
        (dirty || base.id < 0 || draft.items.some((item) => !item.enabled)) &&
        (!std500 || !!capabilities.data?.std500) &&
        !validation
    const {persistDraft, saveDraft, save, cancel, reload} = useRouteDraftPersistence({
        reason,
        formDirty,
        uncertain,
        std500,
        capabilities,
        isCurrentContext,
        creationProtection,
        base,
        draft,
        isLocked: () => locked.current,
        setLocked: (value) => {
            locked.current = value
        },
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
    })
    async function applyStandard() {
        if (locked.current || uncertain || formDirty || reason || !routeKind || !isCurrentContext())
            return
        locked.current = true
        setApplyingStandard(true)
        try {
            const manual = draft.id < 0 ? creationProtection : undefined
            if (manual) {
                await manual.validate()
                if (!isCurrentContext()) return
                if (!manual.context.fulcrumNumbers.length)
                    throw new Error(
                        'В конфигурации агрегата нет реальных опор для стандартного маршрута.',
                    )
            }
            const name = manual && !draft.name.trim() ? manual.context.name : draft.name
            const {warnings: previewWarnings, ...next} = await standardPreviewRepository.generate(
                name === draft.name ? draft : {...draft, name},
                routeKind,
                manual?.context.fulcrumNumbers,
            )
            if (!isCurrentContext()) return
            if (manual && manualProfile) {
                if (next.name !== name) throw new Error('Маршрут создан с другим названием.')
                verifyCreationPreview(next, manual.context, manualProfile)
            }
            let applied = false
            function applyPreview() {
                applied = true
                setWarnings(previewWarnings)
                setDraft(next)
                setStandardPreview(true)
                setIdReplacements({})
                setRevision((value) => value + 1)
            }
            if (!manual) applyPreview()
            const saved = await persistDraft(next, manual ? applyPreview : undefined)
            if (!applied || !isCurrentContext()) return
            if (previewWarnings.length)
                toast.warning('Стандартный маршрут сформирован с предупреждениями', {
                    description: previewWarnings.join('\n'),
                })
            return {saved}
        } catch (error) {
            if (!isCurrentContext()) return
            const description =
                error instanceof Error ? error.message : 'Не удалось применить стандартный маршрут'
            toast.error('Не удалось сформировать стандартный маршрут', {description})
        } finally {
            setApplyingStandard(false)
            locked.current = false
        }
    }
    const mutate = useRouteDraftMutation({
        locked,
        std500,
        reason,
        uncertain,
        routeKind,
        draft,
        base,
        capabilities,
        setMutating,
        setDraft,
        setWarnings,
        setFormDirty,
        setRevision,
    })
    return {
        base,
        draft,
        dirty,
        saving,
        applyingStandard,
        mutating,
        mutate,
        formDirty,
        setFormDirty,
        warnings,
        retryCapabilities: () => void capabilities.refetch(),
        canApplyStandard: routeKind !== undefined,
        canReplaceWorkingBase,
        applyStandard,
        uncertain,
        reason,
        localEditOnly: analyzerMismatch && !conversionReason,
        revision,
        idReplacements,
        std500,
        validation,
        canSave,
        capabilities: capabilities.data,
        canRetryCapabilities,
        unavailableCapabilitiesReason:
            std500 && capabilities.isSuccess && !routeRestriction ? reason : '',
        save,
        saveDraft,
        cancel,
        reload,
        updateItem,
        rename: (name: string) => setDraft((current) => ({...current, name})),
        remove: (id: number) =>
            setDraft((current) => ({
                ...current,
                items: current.items.filter((item) => item.id !== id),
            })),
        duplicate: (item: RouteItem) => {
            setIdReplacements({})
            setDraft((current) => ({
                ...current,
                items: [
                    ...current.items,
                    {
                        ...structuredClone(item),
                        id: Math.min(0, ...current.items.map((row) => row.id)) - 1,
                        sortOrder: Math.max(0, ...current.items.map((row) => row.sortOrder)) + 1,
                    },
                ],
            }))
        },
    }
}

export type RouteDraftModel = ReturnType<typeof useRouteDraft>
