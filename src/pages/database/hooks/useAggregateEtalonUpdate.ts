import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useRef, useState} from 'react'
import {toast} from 'sonner'

import {invalidateEtalons, etalonNodeId} from '@/entities/etalon'
import {useSessionStore} from '@/entities/session'
import {ApiResponseError, queryKeys} from '@/shared/api'

import {etalonUpdateApi} from '../api/etalon-update'
import {
    prepareEtalonUpdate,
    readEtalonUpdateOutcome,
    type EtalonUpdateAnswer,
    type EtalonUpdatePlan,
    type EtalonUpdatePreparation,
    type EtalonUpdateSelection,
} from '../api/etalon-update-plan'
import type {
    FullEtalonAssignmentPlan,
    FullEtalonAssignmentReceipt,
} from '../api/full-etalon-assignment'
import type {
    EtalonBlockDecision,
    EtalonPictureRead,
    EtalonUpdateRead,
    EtalonUpdateResponse,
} from '../model/etalon-update'
import {
    etalonUpdateError,
    isEtalonPlanConflict,
    isEtalonPreApplyRefusal,
} from '../utils/etalon-update-plan'
import {fullEtalonAssignmentError} from '../utils/full-etalon-assignment'
import {useEtalonEditorRefresh} from './useEtalonEditorRefresh'
import {useFullEtalonAssignment} from './useFullEtalonAssignment'

type Difference = Extract<EtalonUpdatePreparation, {kind: 'difference'}>
type BlockMismatch = Extract<EtalonUpdatePreparation, {kind: 'block-mismatch'}>
type FullOutcome = {
    plan: FullEtalonAssignmentPlan
    receipt?: FullEtalonAssignmentReceipt
    message?: string
    needsReread?: boolean
}
type Outcome = {
    plan: EtalonUpdatePlan
    receipt?: EtalonUpdateResponse
    configuration?: EtalonUpdateRead
    pictures?: EtalonPictureRead
    routes?: Awaited<ReturnType<typeof readEtalonUpdateOutcome>>['routes']
    message?: string
    needsReread?: boolean
}

/** Управляет предпросмотром, одним применением и чтением результата обновления. */
export function useAggregateEtalonUpdate(
    id: number,
    enabled: boolean,
    refreshProperties: () => Promise<void>,
    fixedEtalon = false,
) {
    const client = useQueryClient()
    const [sessionId] = useState(() => useSessionStore.getState().sessionId)
    const isCurrentSession = () => useSessionStore.getState().sessionId === sessionId
    const editor = useEtalonEditorRefresh(id)
    const canApply = enabled && (!editor.state || editor.state.status === 'ready')
    const full = useFullEtalonAssignment(id, isCurrentSession)
    const catalog = useQuery({
        queryKey: queryKeys.etalons,
        queryFn: etalonUpdateApi.list,
        enabled: !fixedEtalon,
        refetchOnMount: 'always',
        retry: false,
    })
    const mutation = useMutation({
        mutationKey: queryKeys.database.applyEtalonUpdate(id),
        networkMode: 'always',
        mutationFn: (plan: EtalonUpdatePlan) => {
            if (!isCurrentSession()) throw Error('Сессия изменилась.')
            return etalonUpdateApi.apply(plan.input, plan.preview.previewSha256)
        },
        retry: false,
    })
    const requested = useRef<EtalonUpdateSelection | undefined>(undefined)
    const locked = useRef(false)
    const [busy, setBusy] = useState('')
    const [notice, setNotice] = useState('')
    const [plan, setPlan] = useState<EtalonUpdatePlan>()
    const [difference, setDifference] = useState<Difference>()
    const [blockMismatch, setBlockMismatch] = useState<BlockMismatch>()
    const [fullPlan, setFullPlan] = useState<FullEtalonAssignmentPlan>()
    const [fullOutcome, setFullOutcome] = useState<FullOutcome>()
    const [outcome, setOutcome] = useState<Outcome>()
    const [routeNeedsRefresh, setRouteNeedsRefresh] = useState(false)

    const refreshEtalonCatalog = (etalonId: number) =>
        invalidateEtalons(client, etalonNodeId(etalonId))

    async function run(label: string, work: () => Promise<void>) {
        if (locked.current || !isCurrentSession()) return
        locked.current = true
        setBusy(label)
        try {
            await work()
        } finally {
            locked.current = false
            setBusy('')
        }
    }

    async function buildPlan(selection: EtalonUpdateSelection, previous?: Difference['draft']) {
        requested.current = selection
        setPlan(undefined)
        setDifference(undefined)
        setBlockMismatch(undefined)
        try {
            const result = await prepareEtalonUpdate(id, selection, previous)
            if (!isCurrentSession()) return
            if (result.kind === 'plan') setPlan(result.plan)
            else if (result.kind === 'difference') setDifference(result)
            else setBlockMismatch(result)
        } catch (error) {
            if (!isCurrentSession()) return
            const message = etalonUpdateError(error, selection.direction)
            if (selection.routes) setRouteNeedsRefresh(true)
            setNotice(message)
            toast.warning(message)
        }
    }

    async function checkOutcome(current: Outcome) {
        if (!isCurrentSession()) return false
        try {
            const {check, configuration, pictures, routes, revision, currentMatchesPlan} =
                await readEtalonUpdateOutcome(current.plan, current.receipt)
            if (!isCurrentSession()) return false
            const reverse = current.plan.input.direction === 'unit-to-etalon'
            const laterRevision =
                current.receipt && revision && revision > current.receipt.finalRevision
            const stagesMatch = current.receipt?.performed.every(
                (stage, index) =>
                    current.plan.preview.preliminary[index]?.wouldChangeCount ===
                    stage.changedCount,
            )
            const confirmed =
                check.matches &&
                current.receipt?.databaseWritePerformed &&
                stagesMatch &&
                (!reverse || revision === current.receipt.finalRevision)
            const message = !current.receipt
                ? `Исход неизвестен. Контрольное чтение показывает текущее состояние ${reverse ? 'эталона' : 'агрегата'}.`
                : laterRevision
                  ? 'Сервер подтвердил запись. После обновления эталон изменился снова.'
                  : !confirmed
                    ? 'Контрольное чтение выполнено. Серверный результат расходится с предпросмотром.'
                    : 'Контрольное чтение выполнено. Данные совпадают с планом.'
            setOutcome({
                ...current,
                configuration,
                pictures,
                routes,
                message,
                needsReread: !confirmed && !laterRevision,
            })
            if (!confirmed) toast.warning(message)
            return currentMatchesPlan
        } catch {
            if (!isCurrentSession()) return false
            const message = current.receipt
                ? 'Сервер ответил на запись. Контрольное чтение не удалось.'
                : 'Исход неизвестен. Контрольное чтение не удалось.'
            setOutcome({...current, message, needsReread: true})
            toast.error(message)
            return false
        }
    }

    async function confirmFullOutcome(current: FullOutcome) {
        if (!isCurrentSession()) return
        const matches = await full.verify(current.plan, current.receipt).catch(() => false)
        if (!isCurrentSession()) return
        const message = matches
            ? 'Контрольное чтение подтвердило полное присваивание. История диагнозов доступна.'
            : current.receipt
              ? 'Полное присваивание записано. Контрольное чтение пока не подтвердило результат.'
              : 'Исход неизвестен. Контрольное чтение пока не подтвердило полное присваивание.'
        setFullOutcome({...current, message, needsReread: !matches})
        if (!matches) {
            editor.defer(() => full.verify(current.plan, current.receipt))
            toast.warning(message)
        }
        await Promise.allSettled([
            full.invalidateQueries(),
            refreshProperties(),
            matches ? editor.refresh(null) : undefined,
        ])
    }

    return {
        canApply,
        catalog,
        plan,
        difference: difference?.choice,
        blockMismatch,
        fullPlan,
        fullOutcome,
        outcome,
        notice,
        busy,
        routeNeedsRefresh,
        clear: () => {
            setPlan(undefined)
            setNotice('')
            setDifference(undefined)
            setBlockMismatch(undefined)
            setFullPlan(undefined)
            setRouteNeedsRefresh(false)
        },
        preview: (selection: EtalonUpdateSelection) =>
            run('Подготовка предпросмотра…', async () => {
                setNotice('')
                await buildPlan(selection)
            }),
        choose: (selection: EtalonUpdateSelection, decision: EtalonUpdateAnswer['decision']) => {
            if (!difference || (decision === 'IDYES' && !difference.choice.canReplace)) return
            return run('Подготовка предпросмотра…', async () => {
                setNotice('')
                await buildPlan(
                    {...selection, blockChoice: difference.draft.blockChoice},
                    {
                        ...difference.draft,
                        answers: [...difference.draft.answers, {...difference.choice, decision}],
                    },
                )
            })
        },
        chooseBlocks: (decision: EtalonBlockDecision) => {
            if (!blockMismatch || !canApply) return
            return run('Подготовка предпросмотра…', async () => {
                const {selection, revision, configurationHash, etalonCount, unitCount} =
                    blockMismatch
                setNotice('')
                await buildPlan({
                    ...selection,
                    blockChoice: {decision, revision, configurationHash, etalonCount, unitCount},
                })
            })
        },
        previewFull: () => {
            if (!blockMismatch || !canApply) return
            return run('Подготовка полного присваивания…', async () => {
                setNotice('')
                try {
                    const preview = await full.preview({
                        etalonId: blockMismatch.selection.etalonId,
                        expectedRevision: blockMismatch.revision,
                    })
                    if (!isCurrentSession()) return
                    setFullPlan(preview)
                    setBlockMismatch(undefined)
                } catch (error) {
                    if (!isCurrentSession()) return
                    const {kind, message} = fullEtalonAssignmentError(error)
                    setNotice(message)
                    toast.warning(message)
                    if (kind === 'stale') await buildPlan(blockMismatch.selection)
                }
            })
        },
        applyFull: () => {
            if (!fullPlan || fullPlan.unavailableReason || !canApply) return
            return run('Полное присваивание и контрольное чтение…', async () => {
                setFullPlan(undefined)
                setNotice('')
                editor.start()
                let receipt: FullEtalonAssignmentReceipt | undefined
                try {
                    receipt = await full.apply(fullPlan)
                } catch (error) {
                    if (!isCurrentSession()) return
                    const result = fullEtalonAssignmentError(error)
                    if (result.kind !== 'unknown') {
                        setNotice(result.message)
                        toast.warning(result.message)
                        await Promise.allSettled([editor.refresh(null), refreshProperties()])
                        return
                    }
                }
                await confirmFullOutcome({plan: fullPlan, receipt})
            })
        },
        apply: () => {
            if (
                !plan ||
                !canApply ||
                !plan.preview.preliminary.some((stage) => stage.wouldChangeCount)
            )
                return
            return run('Обновление и контрольное чтение…', async () => {
                setPlan(undefined)
                setNotice('')
                const {etalonId, mask, direction} = plan.input
                const reverse = direction === 'unit-to-etalon'
                if (!reverse) editor.start()
                let receipt: EtalonUpdateResponse | undefined
                try {
                    receipt = await mutation.mutateAsync(plan)
                } catch (error) {
                    if (!isCurrentSession()) return
                    if (error instanceof ApiResponseError && isEtalonPlanConflict(error.message)) {
                        const message = etalonUpdateError(error, direction)
                        setNotice(message)
                        toast.warning(message)
                        await Promise.all([
                            buildPlan({
                                ...requested.current,
                                etalonId,
                                mask,
                                direction,
                                routes: plan.routes,
                                blockChoice: plan.blockChoice,
                            }),
                            reverse ? catalog.refetch() : editor.refresh(null),
                        ])
                        return
                    }
                    if (
                        error instanceof ApiResponseError &&
                        isEtalonPreApplyRefusal(error.message)
                    ) {
                        const message = etalonUpdateError(error, direction)
                        setNotice(message)
                        toast.warning(message)
                        await Promise.allSettled([
                            reverse ? undefined : editor.refresh(null),
                            catalog.refetch(),
                        ])
                        return
                    }
                }
                const currentMatchesPlan = await checkOutcome({plan, receipt})
                if (!isCurrentSession()) return
                if (plan.routes) {
                    const keys = reverse
                        ? [queryKeys.database.etalonExchangeRoutes('etalon', etalonId)]
                        : [
                              queryKeys.database.etalonExchangeRoutes('unit', id),
                              queryKeys.routesEditor.list(id, false),
                              queryKeys.routesEditor.std500WorkingBaseRoutes(id),
                              queryKeys.dataImport.routes(id),
                              queryKeys.dataImport.bindingsRoot,
                          ]
                    await Promise.allSettled(
                        keys.map((queryKey) => client.invalidateQueries({queryKey})),
                    )
                    if (!isCurrentSession()) return
                }
                if (reverse) {
                    await refreshEtalonCatalog(etalonId)
                    return
                }
                const mayRefresh = receipt || currentMatchesPlan
                if (!mayRefresh)
                    editor.defer(
                        async () => (await readEtalonUpdateOutcome(plan)).currentMatchesPlan,
                    )
                await Promise.allSettled([
                    refreshProperties(),
                    client.invalidateQueries({queryKey: queryKeys.equipment.units}),
                    client.invalidateQueries({queryKey: queryKeys.equipment.legacyTreeState(id)}),
                    mask & 1
                        ? client.invalidateQueries({queryKey: queryKeys.equipment.schemeImages(id)})
                        : undefined,
                    mask & 4
                        ? client.invalidateQueries({
                              queryKey: queryKeys.home.concreteConfiguration(id),
                          })
                        : undefined,
                    mayRefresh ? editor.refresh(null) : undefined,
                    client.invalidateQueries({queryKey: queryKeys.home.aggregateScheme(id)}),
                ])
            })
        },
        readAgain: () => {
            if (fullOutcome?.needsReread)
                return run('Контрольное чтение…', () => confirmFullOutcome(fullOutcome))
            if (outcome)
                return run('Контрольное чтение…', async () => {
                    const currentMatchesPlan = await checkOutcome(outcome)
                    if (!isCurrentSession()) return
                    if (outcome.plan.input.direction === 'unit-to-etalon') {
                        await refreshEtalonCatalog(outcome.plan.input.etalonId)
                        return
                    }
                    if (
                        (outcome.receipt || currentMatchesPlan) &&
                        editor.state?.status === 'read-required'
                    )
                        await Promise.allSettled([editor.refresh(null), refreshProperties()])
                })
        },
    }
}
