import {useMutation, useQueries, useQuery, useQueryClient} from '@tanstack/react-query'
import {useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {ApiResponseError, queryKeys} from '@/shared/api'

import {readExchangeRoutes} from '../api/etalon-update-routes'
import {
    readGroupMemberOutcome,
    readGroupPlacements,
    readGroupTargets,
    requestGroupPlan,
} from '../api/group-etalon-update'
import {
    prepareGroupEtalonUpdate,
    type GroupMemberChoice,
    type GroupMemberDecision,
    type GroupPlan,
    type GroupSelection,
} from '../api/group-etalon-update-plan'
import {useAggregateEditorActivity} from '../model/editor-activity'
import type {Etalon, EtalonBlockDecision} from '../model/etalon-update'
import type {ExchangeRouteSelection} from '../model/etalon-update-routes'
import type {GroupTargetRequest, GroupUpdateResponse} from '../model/group-etalon-update'
import {
    etalonUpdateError,
    isEtalonPlanConflict,
    isEtalonPreApplyRefusal,
} from '../utils/etalon-update-plan'
import {refreshEtalonDraftCache} from './useEtalonEditorRefresh'

type GroupOutcome = {
    receipt?: GroupUpdateResponse
    results: Record<number, Awaited<ReturnType<typeof readGroupMemberOutcome>> | undefined>
}

function selectError(error: unknown) {
    if (error instanceof ApiResponseError) {
        if (
            /R15I_(?:TEMPLATE_NOT_MATERIALIZED|OBJECT_REQUIRED:etalon.templateIdentity)/.test(
                error.message,
            )
        )
            return 'У эталона R13 нет подтверждённого имени связи.'
        if (
            /R15I_(?:SELECTION_STALE|ETALON_REVISION_CONFLICT|NO_MATCHED_UNITS|SELECTED_UNIT_MISSING)/.test(
                error.message,
            )
        )
            return 'Эталон или состав группы изменился. Заново выберите область и перечитайте получателей.'
        if (
            /R15I_(?:UNUSED_TARGET_OPTIONS|PLACEMENT_LEVEL_BINDING_NOT_IN_DATABASE|SCOPE_PLACEMENT)/.test(
                error.message,
            )
        )
            return 'Состав или размещение изменились. Повторите выбор уровней и получателей.'
        if (error.message === 'R15I_GROUP_SESSION_REQUIRED')
            return 'Для обновления группы требуется действующая сессия.'
    }
    return etalonUpdateError(error, 'etalon-to-unit')
}

/** Готовит решения индивидуально и подтверждает их одним групповым запросом. */
export function useGroupEtalonUpdate(
    etalon: Pick<Etalon, 'etalonId' | 'revision' | 'name'>,
    mask: number,
) {
    const client = useQueryClient()
    const activity = useAggregateEditorActivity()
    const [initialSession] = useState(() => useSessionStore.getState().sessionId)
    const isCurrent = () => useSessionStore.getState().sessionId === initialSession
    const [selection, setSelection] = useState<GroupSelection>()
    const [group, setGroup] = useState<GroupPlan>()
    const [outcome, setOutcome] = useState<GroupOutcome>()
    const [choices, setChoices] = useState<Record<number, GroupMemberChoice>>({})
    const [decisions, setDecisions] = useState<Record<number, GroupMemberDecision>>({})
    const [busy, setBusy] = useState('')
    const locked = useRef(false)

    const placements = useQuery({
        queryKey: queryKeys.database.etalonGroupPlacements,
        queryFn: readGroupPlacements,
        retry: false,
    })
    const etalonRoutes = useQuery({
        queryKey: queryKeys.database.etalonExchangeRoutes('etalon', etalon.etalonId),
        queryFn: () => readExchangeRoutes('etalon', etalon.etalonId),
        enabled: Boolean(mask & 8) && Boolean(selection?.targets.members.length),
        retry: false,
    })
    const routeQueries = useQueries({
        queries:
            mask & 8
                ? (selection?.targets.members ?? []).map(({unitId}) => ({
                      queryKey: queryKeys.database.etalonExchangeRoutes('unit', unitId),
                      queryFn: () => readExchangeRoutes('unit', unitId),
                      retry: false,
                  }))
                : [],
    })
    const apply = useMutation({
        mutationKey: queryKeys.database.applyGroupEtalonUpdate(etalon.etalonId),
        networkMode: 'always',
        mutationFn: ({input, targets, preview}: GroupPlan) => {
            if (!isCurrent()) throw Error('Сессия изменилась.')
            return requestGroupPlan(input, targets, preview.previewSha256)
        },
        retry: false,
    })

    async function run(label: string, work: () => Promise<void>) {
        if (locked.current || !isCurrent()) return
        locked.current = true
        setBusy(label)
        try {
            await work()
        } finally {
            setBusy('')
            locked.current = false
        }
    }

    function clearPlan(changed?: number) {
        setGroup(undefined)
        setDecisions({})
        setChoices((previous) => (changed === undefined ? {} : {...previous, [changed]: {}}))
    }

    async function load(request: GroupTargetRequest) {
        await run('Получаем список агрегатов…', async () => {
            setSelection(undefined)
            clearPlan()
            try {
                const targets = await readGroupTargets(request)
                if (isCurrent()) setSelection({request, targets})
            } catch (error) {
                if (isCurrent()) toast.error(selectError(error))
            }
        })
    }

    async function prepare(routes: Record<number, ExchangeRouteSelection | undefined>) {
        if (!selection || !mask || outcome) return
        await run('Строим предпросмотр группы…', async () => {
            setGroup(undefined)
            try {
                const preparation = await prepareGroupEtalonUpdate(
                    etalon,
                    selection,
                    mask,
                    routes,
                    choices,
                )
                if (!isCurrent()) return
                if (preparation.kind === 'decisions') setDecisions(preparation.decisions)
                else {
                    setDecisions({})
                    setGroup(preparation.plan)
                }
            } catch (error) {
                if (isCurrent()) toast.error(selectError(error))
            }
        })
    }

    async function readOutcome(groupPlan: GroupPlan, receipt?: GroupUpdateResponse) {
        if (!isCurrent()) return
        const storeSession = initialSession
        const entries = await Promise.all(
            groupPlan.plans.map(async ({unitId, plan}, index) => {
                const member = groupPlan.targets.members[index]!
                const verify = () => readGroupMemberOutcome(member, plan, receipt)
                const profile = await verify().catch(() => undefined)
                const ready =
                    (profile?.matches ||
                        profile?.unchangedWithoutReceipt ||
                        (!receipt && profile?.currentMatchesPlan)) &&
                    storeSession === useSessionStore.getState().sessionId &&
                    (await refreshEtalonDraftCache(client, unitId, storeSession).catch(() => false))
                const result = profile && {...profile, matches: profile.matches && ready === true}
                if (storeSession === useSessionStore.getState().sessionId) {
                    activity.setEtalonUpdate(
                        unitId,
                        ready ? 'ready' : 'read-required',
                        ready
                            ? undefined
                            : async () => {
                                  const check = await verify()
                                  return (
                                      check.matches ||
                                      check.unchangedWithoutReceipt ||
                                      (!receipt && check.currentMatchesPlan)
                                  )
                              },
                    )
                    await Promise.allSettled([
                        client.invalidateQueries({
                            queryKey: queryKeys.database.aggregateProperties(unitId),
                        }),
                        client.invalidateQueries({
                            queryKey: queryKeys.equipment.legacyTreeState(unitId),
                        }),
                        client.invalidateQueries({
                            queryKey: queryKeys.equipment.schemeImages(unitId),
                        }),
                        client.invalidateQueries({
                            queryKey: queryKeys.home.aggregateScheme(unitId),
                        }),
                        groupPlan.input.mask & 4
                            ? client.invalidateQueries({
                                  queryKey: queryKeys.home.concreteConfiguration(unitId),
                              })
                            : undefined,
                        client.invalidateQueries({
                            queryKey: queryKeys.database.etalonExchangeRoutes('unit', unitId),
                        }),
                        ...(plan.routes
                            ? [
                                  client.invalidateQueries({
                                      queryKey:
                                          queryKeys.routesEditor.std500WorkingBaseRoutes(unitId),
                                  }),
                                  client.invalidateQueries({
                                      queryKey: queryKeys.routesEditor.list(unitId, false),
                                  }),
                                  client.invalidateQueries({
                                      queryKey: queryKeys.dataImport.routes(unitId),
                                  }),
                              ]
                            : []),
                    ])
                }
                return [unitId, result] as const
            }),
        )
        if (storeSession !== useSessionStore.getState().sessionId) return
        if (groupPlan.input.mask & 8)
            await client
                .invalidateQueries({queryKey: queryKeys.dataImport.bindingsRoot})
                .catch(() => undefined)
        if (storeSession !== useSessionStore.getState().sessionId) return
        setOutcome({receipt, results: Object.fromEntries(entries)})
        await client.invalidateQueries({queryKey: queryKeys.equipment.units}).catch(() => undefined)
        if (!receipt || entries.some(([, result]) => !result?.matches))
            toast.warning(
                receipt
                    ? 'Часть результатов еще не подтверждена.'
                    : 'Исход записи неизвестен. Проверьте результаты по агрегатам.',
            )
    }

    return {
        placements,
        etalonRoutes,
        routeQueries,
        busy,
        selection,
        group,
        outcome,
        decisions,
        clearSelection: () => {
            setSelection(undefined)
            clearPlan()
        },
        clearPlan,
        load,
        prepare,
        chooseBlocks: (id: number, decision: EtalonBlockDecision) => {
            const mismatch = decisions[id]
            if (mismatch?.kind !== 'block-mismatch') return
            const {revision, configurationHash, etalonCount, unitCount} = mismatch
            setChoices((previous) => ({
                ...previous,
                [id]: {blocks: {decision, revision, configurationHash, etalonCount, unitCount}},
            }))
            setDecisions(({[id]: _decision, ...rest}) => rest)
        },
        chooseNested: (id: number, decision: 'IDYES' | 'IDNO') => {
            const difference = decisions[id]
            if (difference?.kind !== 'difference') return
            const draft = {
                ...difference.draft,
                answers: [...difference.draft.answers, {...difference.choice, decision}],
            }
            setChoices((previous) => ({...previous, [id]: {blocks: draft.blockChoice, draft}}))
            setDecisions(({[id]: _decision, ...rest}) => rest)
        },
        confirm: async () => {
            if (!group || !selection || outcome || activity.protected) return
            if (
                group.plans.some(({unitId}) =>
                    ['writing', 'reading', 'read-required'].includes(
                        activity.etalonUpdates[unitId]?.status ?? '',
                    ),
                )
            ) {
                toast.warning('Сначала завершите проверку предыдущего обновления получателей.')
                return
            }
            await run('Обновляем группу и перечитываем результат…', async () => {
                const sessionId = useSessionStore.getState().sessionId
                for (const {unitId} of group.plans) activity.setEtalonUpdate(unitId, 'writing')
                let receipt: GroupUpdateResponse | undefined
                try {
                    receipt = await apply.mutateAsync(group)
                } catch (error) {
                    if (sessionId !== useSessionStore.getState().sessionId) return
                    if (
                        error instanceof ApiResponseError &&
                        (isEtalonPlanConflict(error.message) ||
                            isEtalonPreApplyRefusal(error.message))
                    ) {
                        await Promise.all(
                            group.plans.map(async ({unitId}) => {
                                const fresh = await refreshEtalonDraftCache(
                                    client,
                                    unitId,
                                    sessionId,
                                ).catch(() => false)
                                if (sessionId === useSessionStore.getState().sessionId)
                                    activity.setEtalonUpdate(
                                        unitId,
                                        fresh ? 'ready' : 'read-required',
                                    )
                            }),
                        )
                        if (sessionId !== useSessionStore.getState().sessionId) return
                        clearPlan()
                        toast.warning(selectError(error))
                        return
                    }
                }
                if (sessionId === useSessionStore.getState().sessionId)
                    await readOutcome(group, receipt)
            })
        },
        reread: () =>
            group && outcome
                ? run('Перечитываем результат…', () => readOutcome(group, outcome.receipt))
                : undefined,
    }
}
