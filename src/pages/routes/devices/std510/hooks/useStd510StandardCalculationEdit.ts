import {useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {flushSync} from 'react-dom'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {readDiagnosticRoutes} from '../../../api/routes-repository'
import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {EditorConfigFields} from '../../../model/editor-config'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {saveMeasureRouteSelection} from '../../../utils/route-selection'
import {fingerprint, selectionAfterDelete, unwrap} from '../../../utils/utils'
import {
    saveCalculationChange,
    type CoverageDecision,
} from '../../std500/api/std500-calculation-change'
import {useDeviceCalculationCapabilities} from '../../std500/hooks/useDeviceCalculationCapabilities'
import {calculationEditError, validCalculationFields} from '../../std500/model/calculation-function'
import {
    calculationStandardFamily,
    hasDeviceCalculationProfile,
} from '../../std500/model/calculation-standard-family'
import {
    previewStandardCalculationCoverage,
    readSavedStandardCalculationChanges,
    saveStandardCalculationChanges,
    std510WireChange,
    type StandardCalculationChange,
    type StandardCalculationCoverage,
    type StandardCalculationSaveReceipt,
    type StandardCalculationTarget,
} from '../api/std510-standard-calculation-change'

type Draft = {base: RouteItem; body: EditorConfigFields | null}
type Pending = {draft: Draft; decision: CoverageDecision; coverage?: StandardCalculationCoverage}
type SaveAttempt = {
    target: StandardCalculationTarget
    pending: Pending[]
    removesEntireRoute: boolean
    receipt?: StandardCalculationSaveReceipt
}
type CoveragePrompt =
    | {receipt: StandardCalculationCoverage; next: number}
    | {
          receipt: StandardCalculationCoverage
          pending: Pending[]
      }

function toChange({base, body}: Draft): StandardCalculationChange {
    return {
        itemId: base.id,
        expectedDiagnosisConfig: base.measurementConfig,
        diagnosisConfig: body && {standard: body},
    }
}

function matchesBase(draft: Draft) {
    return (
        fingerprint(toChange(draft).diagnosisConfig) === fingerprint(draft.base.measurementConfig)
    )
}

function persistDraft(
    staged: Map<number, Pending>,
    draft: Draft,
    decision: CoverageDecision,
    coverage?: StandardCalculationCoverage,
) {
    const next = new Map(staged)
    if (matchesBase(draft)) next.delete(draft.base.id)
    else next.set(draft.base.id, {draft, decision, coverage})
    return next
}

/** Проверяет правки перед сменой функции и сохраняет принятые изменения всего маршрута. */
export function useBatchStandardCalculationEdit(
    page: RoutesPageModel,
    onLastRemoved: (id: number) => void,
) {
    const route = page.route
    const routeFamily = calculationStandardFamily(route?.raw)
    const device = hasDeviceCalculationProfile(routeFamily)
    const family = routeFamily ?? 'STD510'
    const std500 = routeFamily === 'STD500'
    const capabilities = useDeviceCalculationCapabilities(
        (device || std500) && page.sessionId ? routeFamily : undefined,
    )
    const [std500Mode, setStd500Mode] = useState<{sessionId: symbol; batch: boolean}>()
    const std500Batch = std500Mode?.sessionId === page.sessionId ? std500Mode?.batch : undefined
    const waitingForBatchSupport = std500 && !!page.sessionId && std500Batch === undefined
    // Повторное чтение возможностей API не должно менять редактор открытого расчёта.
    if (waitingForBatchSupport && page.sessionId && !capabilities.isPending)
        setStd500Mode({sessionId: page.sessionId, batch: capabilities.data?.edit === true})
    const standard =
        routeFamily === 'STD510' ||
        device ||
        (std500 && (waitingForBatchSupport || std500Batch === true))
    const item = standard ? route?.items.find(({id}) => id === page.functionId) : undefined
    const measureRouteId = route?.raw.measureRouteId
    const currentTarget =
        route && typeof measureRouteId === 'number'
            ? {uid: route.uid, measureRouteId, diagnosticRouteId: route.id}
            : undefined

    const [active, setActive] = useState<Draft | null>(null)
    const [staged, setStaged] = useState(new Map<number, Pending>())
    const [prompt, setPrompt] = useState<CoveragePrompt | null>(null)
    const [confirming, setConfirming] = useState(false)
    const [busy, setBusy] = useState(false)
    const [unconfirmed, setUnconfirmed] = useState<SaveAttempt | null>(null)
    const target = unconfirmed?.target ?? currentTarget
    const writing = useRef(false)
    const mounted = useRef(false)
    const client = useQueryClient()
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])

    const current = item && active?.base.id === item.id ? active : null
    const stagedItem = item && staged.get(item.id)?.draft
    const selected = current ?? stagedItem
    const body = selected ? selected.body : item && unwrap(item.measurementConfig)?.body
    const currentChanged =
        !!current &&
        fingerprint(toChange(current).diagnosisConfig) !==
            fingerprint(stagedItem ? toChange(stagedItem).diagnosisConfig : item?.measurementConfig)
    const dirty = !!unconfirmed || staged.size > 0 || currentChanged
    const valid = !body || validCalculationFields(body, family)
    const enabled = !!(
        standard &&
        (std500 ? std500Batch : family === 'STD510' || capabilities.data?.edit) &&
        target &&
        page.sessionId &&
        page.routes.isSuccess &&
        !page.calculationReadOnly &&
        !page.unavailable
    )
    const canReconcile = !!(unconfirmed && standard && page.sessionId && !page.calculationReadOnly)
    const editable = enabled && !!item && !unconfirmed
    const canSave =
        (enabled || canReconcile) &&
        dirty &&
        !busy &&
        (!currentChanged || valid) &&
        !confirming &&
        !prompt
    const canRemoveItems = enabled && !busy && !confirming && !prompt && !unconfirmed
    useRouteProtection(page.routeNavigation, dirty, busy, currentChanged, busy, standard)

    const isCurrent = () =>
        mounted.current && page.sessionId === useSessionStore.getState().sessionId

    function change(next: EditorConfigFields | null) {
        if (!editable || !item || writing.current) return
        const draft = {base: selected?.base ?? item, body: next}
        if (staged.has(item.id) && matchesBase(draft))
            setStaged(persistDraft(staged, draft, 'check'))
        setActive(draft)
    }

    function removeItems(items: RouteItem[]) {
        if (!route || !canRemoveItems || writing.current || !isCurrent()) return
        const ids = new Set(items.map(({id}) => id))
        const bases = route.items.filter(({id}) => ids.has(id))
        if (!bases.length) return

        setStaged((previous) => {
            const next = new Map(previous)
            for (const row of bases) {
                const stagedDraft = previous.get(row.id)?.draft
                if (stagedDraft?.body === null) continue
                const base = current?.base.id === row.id ? current.base : (stagedDraft?.base ?? row)
                next.set(row.id, {draft: {base, body: null}, decision: 'check'})
            }
            return next
        })
        if (current && ids.has(current.base.id)) setActive(null)
    }

    function cancel() {
        if (writing.current) return
        setUnconfirmed(null)
        setActive(null)
        setStaged(new Map())
        setPrompt(null)
        setConfirming(false)
        void page.routes.refetch()
    }

    async function run(operation: () => Promise<void>) {
        if (writing.current || !isCurrent()) return
        writing.current = true
        setBusy(true)
        try {
            await operation()
        } catch (error) {
            if (isCurrent()) toast.error(calculationEditError(error))
        } finally {
            writing.current = false
            if (isCurrent()) setBusy(false)
        }
    }

    function switchFunction(
        next: number,
        draft?: Draft,
        decision: CoverageDecision = 'check',
        coverage?: StandardCalculationCoverage,
    ) {
        // Снимаем защиту только текущей формы. Защита выхода со страницы сохраняется.
        flushSync(() => {
            if (draft) setStaged(persistDraft(staged, draft, decision, coverage))
            setActive(null)
            setPrompt(null)
            setBusy(false)
        })
        page.select('function', String(next))
    }

    function select(next: number) {
        if (next === page.functionId || writing.current || !standard) return
        if (!current || !currentChanged) {
            switchFunction(next)
            return
        }
        if (!target || !enabled) return
        if (!valid) {
            toast.error('Проверьте параметры расчётной функции перед переходом.')
            return
        }
        if (!current.body || matchesBase(current)) {
            switchFunction(next, current)
            return
        }
        void run(async () => {
            const receipt = await previewStandardCalculationCoverage(
                family,
                target,
                toChange(current),
                isCurrent,
            )
            if (!isCurrent()) return
            const proposedSignal =
                receipt.status === 'uncovered' &&
                [...staged.values()].some(({draft, decision, coverage}) => {
                    const freq = device ? coverage?.coveringSignalUpperFreq : 1000
                    const size = device ? coverage?.coveringSignalSize : 8192
                    return (
                        decision === 'addSignal' &&
                        (!device || draft.base.id !== current.base.id) &&
                        !!freq &&
                        !!size &&
                        receipt.requiredFrequency <= freq &&
                        receipt.requiredDuration <= size / freq &&
                        draft.body?.fulcrumNo === current.body?.fulcrumNo &&
                        draft.body?.direction === current.body?.direction
                    )
                })
            if (receipt.status === 'uncovered' && !proposedSignal) setPrompt({receipt, next})
            else switchFunction(next, current)
        })
    }

    async function acceptSavedRoute(
        savedTarget: StandardCalculationTarget,
        savedRoute: MeasureRoute | undefined,
        pending: Pending[],
    ) {
        if (!isCurrent()) return
        const key = queryKeys.routesEditor.list(savedTarget.uid, true)
        await client.cancelQueries({queryKey: key, exact: true}, {revert: false})
        if (!isCurrent()) return
        const userId = useSessionStore.getState().user?.id
        flushSync(() => {
            if (!savedRoute) {
                onLastRemoved(savedTarget.measureRouteId)
                if (userId !== undefined)
                    saveMeasureRouteSelection(userId, savedTarget.uid, savedTarget.measureRouteId)
            }
            setActive(null)
            setStaged(new Map())
            setBusy(false)
            setUnconfirmed(null)
            client.setQueryData<MeasureRoute[]>(key, (rows) =>
                rows?.flatMap((row) =>
                    row.id !== savedTarget.diagnosticRouteId
                        ? [row]
                        : savedRoute
                          ? [savedRoute]
                          : [],
                ),
            )
        })
        if (!savedRoute) page.select('route', '')
        else if (
            page.functionId !== null &&
            !savedRoute.items.some(({id}) => id === page.functionId)
        ) {
            const next = selectionAfterDelete(route?.items ?? [], page.functionId, savedRoute.items)
            page.select('function', String(next ?? ''))
        }
        void client.invalidateQueries({
            queryKey: queryKeys.home.diagnosisRoute(savedTarget.uid, savedTarget.diagnosticRouteId),
        })
        void client.invalidateQueries({
            queryKey: queryKeys.home.diagnosisRoute(savedTarget.uid, null),
        })
        if (pending.some(({decision}) => decision === 'addSignal'))
            void client.invalidateQueries({
                queryKey: queryKeys.routesEditor.list(savedTarget.uid, false),
            })
        toast.success('Изменения расчётного маршрута сохранены.')
    }

    async function readUnconfirmedSave({
        target: savedTarget,
        pending,
        removesEntireRoute,
    }: SaveAttempt) {
        const routes = await readDiagnosticRoutes(
            savedTarget.uid,
            [savedTarget.diagnosticRouteId],
            isCurrent,
        )
        if (!isCurrent()) return undefined
        const saved = routes.find(({id}) => id === savedTarget.diagnosticRouteId)
        if (!saved) {
            if (removesEntireRoute) return {route: undefined}
            throw Error('FUNCTION_CHANGED')
        }
        if (
            saved.raw.measureRouteId !== savedTarget.measureRouteId ||
            calculationStandardFamily(saved.raw) !== family
        )
            throw Error('FUNCTION_CHANGED')

        const byId = new Map(saved.items.map((row) => [row.id, row]))
        // Без квитанции серверная нормализация и добавление сигнала остаются неподтверждёнными.
        const expected = pending.map(({draft, decision}) => {
            const row = byId.get(draft.base.id)
            const oldSourceId = draft.base.raw.sourceMeasureItemId ?? null
            const sourceId = row?.raw.sourceMeasureItemId ?? null
            const config = row && fingerprint(row.measurementConfig)
            const {diagnosisConfig} = std510WireChange(toChange(draft))
            return {
                original:
                    config === fingerprint(draft.base.measurementConfig) &&
                    sourceId === oldSourceId,
                saved: diagnosisConfig
                    ? config === fingerprint(diagnosisConfig) &&
                      decision !== 'addSignal' &&
                      (sourceId === null ? decision === 'unbound' : sourceId === oldSourceId)
                    : !row,
            }
        })
        if (expected.every((item) => item.saved)) return {route: saved}
        if (!expected.every((item) => item.original)) throw Error('FUNCTION_CHANGED')
        return undefined
    }

    async function savePending(nextPending: Pending[]) {
        const pending = unconfirmed?.pending ?? nextPending
        if (!route || !target || (!enabled && !canReconcile) || !pending.length) return
        setPrompt(null)
        await run(async () => {
            const entries = pending.map(({draft, decision}) => ({
                change: toChange(draft),
                decision,
            }))
            if (unconfirmed?.receipt) {
                const saved = await readSavedStandardCalculationChanges(
                    family,
                    target,
                    unconfirmed.receipt,
                    entries,
                    isCurrent,
                )
                await acceptSavedRoute(target, saved, pending)
                return
            }
            if (unconfirmed) {
                const result = await readUnconfirmedSave(unconfirmed)
                if (!isCurrent()) return
                if (result) {
                    await acceptSavedRoute(target, result.route, pending)
                    return
                }
            }
            if (!enabled) throw Error('FUNCTION_CHANGED')
            const [only] = entries
            const useSingleSave = family === 'STD510' && entries.length === 1 && only
            const attemptedIds = new Set(entries.map(({change}) => change.itemId))
            const attempt = unconfirmed ?? {
                target,
                pending,
                removesEntireRoute:
                    entries.every(({change}) => change.diagnosisConfig === null) &&
                    route.items.every(({id}) => attemptedIds.has(id)),
            }
            if (!unconfirmed && (!useSingleSave || !only.change.diagnosisConfig))
                setUnconfirmed(attempt)

            if (useSingleSave) {
                const result = await saveCalculationChange(
                    {...target, ...std510WireChange(only.change)},
                    only.decision,
                    isCurrent,
                    'STD510',
                )
                if (!isCurrent()) return
                if (result.status === 'uncovered') setPrompt({receipt: result, pending})
                else await acceptSavedRoute(target, result.route, pending)
                return
            }

            const result = await saveStandardCalculationChanges(family, target, entries, isCurrent)
            if (!isCurrent()) return
            if (result.status === 'uncovered') {
                setUnconfirmed(null)
                setPrompt({receipt: result, pending})
                return
            }
            setUnconfirmed({...attempt, receipt: result})
            const saved = await readSavedStandardCalculationChanges(
                family,
                target,
                result,
                entries,
                isCurrent,
            )
            await acceptSavedRoute(target, saved, pending)
        })
    }

    function confirmSave() {
        setConfirming(false)
        const pending = current && currentChanged ? persistDraft(staged, current, 'check') : staged
        return savePending([...pending.values()])
    }

    function answerCoverage(decision: CoverageDecision) {
        if (!prompt) return
        if ('next' in prompt) {
            if (current) switchFunction(prompt.next, current, decision, prompt.receipt)
        } else {
            void savePending(
                prompt.pending.map((entry) =>
                    entry.draft.base.id === prompt.receipt.itemId ? {...entry, decision} : entry,
                ),
            )
        }
    }

    return {
        standard,
        family,
        checkingCapabilities:
            waitingForBatchSupport || (standard && device && capabilities.isPending),
        unavailableOnServer:
            standard && device && !capabilities.isPending && !capabilities.data?.edit,
        body,
        dirty,
        busy,
        editable,
        removed: selected?.body === null,
        removedIds: [...staged.values()]
            .filter(({draft}) => draft.body === null)
            .map(({draft}) => draft.base.id),
        canSave,
        cancel,
        change,
        canRemoveItems,
        removeItems,
        select,
        bodyFor: (row: RouteItem) => {
            if (row.id === page.functionId) return body
            const draft = staged.get(row.id)?.draft
            return draft ? draft.body : unwrap(row.measurementConfig)?.body
        },
        save: () => {
            if (canSave) setConfirming(true)
        },
        confirming,
        confirmSave,
        dismissSave: () => setConfirming(false),
        coverage: prompt?.receipt ?? null,
        stagingCoverage: prompt !== null && 'next' in prompt,
        answerCoverage,
        closeCoverage: () => setPrompt(null),
    }
}
