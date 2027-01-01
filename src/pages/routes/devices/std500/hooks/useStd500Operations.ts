import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {useController, useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {useActiveAnalyzer} from '@/features/active-analyzer'
import {equipmentRepository} from '@/features/equipment-tree/api/equipment-repository'
import {apiIfaces, apiMethods, diezApi, queryKeys, RequestContextChangedError} from '@/shared/api'

import {routesRepository} from '../../../api/routes-repository'
import type {useRouteEditor} from '../../../hooks/useRouteEditor'
import {useRouteProtection} from '../../../hooks/useRouteProtection'
import {resolveAggregateFulcrums} from '../../../utils/fulcrum-numbering'
import {
    acceptCopyVerificationMismatch,
    RouteCopyVerificationMismatch,
} from '../../../utils/route-copy-verification'
import {unwrap} from '../../../utils/utils'
import {
    std500WorkingBaseRepository,
    Std500WorkingBaseStaleError,
    Std500WorkingBaseUncertainError,
    type ExactStd500WorkingBasePlan,
} from '../api/std500-working-base-repository'
import {buildStd500WorkingBasePlan} from '../utils/std500-operations'

export type Std500Operation = 'working-base-replace' | 'correct-device-type' | 'clean-by-freq'
type Fields = {uid: string; routeId: string; confirmed: boolean}
type PendingCopy = {
    sessionId: symbol
    exact: ExactStd500WorkingBasePlan
    verifying: boolean
    token: symbol
}
type WorkingBasePlan =
    | ReturnType<typeof buildStd500WorkingBasePlan>
    | {
          count: number
          outside: number[]
          exact: ExactStd500WorkingBasePlan
      }

/** Подтверждает операции СТД-500 и сразу сохраняет замену целого маршрута. */
export function useStd500Operations(
    model: ReturnType<typeof useRouteEditor>,
    selectedAnalyzer: string,
) {
    const session = useSessionStore((state) => state.sessionId)
    const [analyzer] = useActiveAnalyzer()
    const mounted = useRef(false)
    const scopeKey = JSON.stringify([model.base.uid, model.base.id, analyzer?.id, selectedAnalyzer])
    const scope = useMemo(() => Symbol(scopeKey), [scopeKey])
    const activeScope = useRef(scope)
    useLayoutEffect(() => {
        activeScope.current = scope
    }, [scope])
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    const current = () =>
        mounted.current && !!session && useSessionStore.getState().sessionId === session
    const canWrite = () => current() && activeScope.current === scope
    const [selection, setSelection] = useState<{
        operation: Std500Operation
        scope: symbol
        session: symbol | null
        plan?: WorkingBasePlan
    } | null>(null)
    const selected = selection?.scope === scope && selection.session === session ? selection : null
    const plan = selected?.plan
    const setPlan = (plan?: WorkingBasePlan) => {
        setSelection((previous) =>
            previous === selected && previous ? {...previous, plan} : previous,
        )
    }
    const client = useQueryClient()
    const recoveryKey = queryKeys.routesEditor.std500WorkingBaseRecovery(
        model.base.uid,
        model.base.id,
    )
    const {data: pendingCopy} = useQuery<PendingCopy | null>({
        queryKey: recoveryKey,
        queryFn: skipToken,
        gcTime: Infinity,
    })
    const pending = session && pendingCopy?.sessionId === session ? pendingCopy : null
    const operation = pending ? 'working-base-replace' : selected?.operation
    const recovery = pending?.verifying === true
    const locked = useRef(false)
    const [reading, setReading] = useState(false)
    const form = useForm<Fields>({
        defaultValues: {uid: '', routeId: '', confirmed: false},
        mode: 'onChange',
    })
    const values = useWatch({control: form.control})
    const sourceRequired = operation === 'working-base-replace'
    const uid = useController({
        name: 'uid',
        control: form.control,
        rules: {
            validate: (value) =>
                !sourceRequired ||
                (/^\d+$/.test(value) && Number(value) > 0) ||
                'Выберите агрегат источника.',
        },
    })
    const routeId = useController({
        name: 'routeId',
        control: form.control,
        rules: {
            validate: (value) =>
                !sourceRequired ||
                (/^\d+$/.test(value) && Number(value) > 0) ||
                'Выберите маршрут источника.',
        },
    })
    const confirmed = useController({
        name: 'confirmed',
        control: form.control,
        rules: {
            validate: (value) =>
                !plan?.outside.length ||
                value ||
                'Подтвердите загрузку функций опор вне диапазона.',
        },
    })
    const loading = model.mutating || model.saving || reading || (!!pending && !recovery)
    const exactCopySupported = model.capabilities?.workingBaseExactCopySupported === true
    useRouteProtection(model.navigation, false, reading, false, reading, sourceRequired)
    const disabled = model.serverEditor.disabled || model.uncertain
    const workingBaseDisabled = exactCopySupported ? !model.canReplaceWorkingBase : disabled
    const operationDisabled = sourceRequired ? workingBaseDisabled : disabled
    const writable = useRef(!workingBaseDisabled)
    useLayoutEffect(() => {
        writable.current = !workingBaseDisabled
    }, [workingBaseDisabled])
    const canReplace = () => canWrite() && writable.current
    const correctionDisabled =
        disabled ||
        model.draft.items.every((item) => {
            const config = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
            return config.legacyDeviceTypeField !== undefined
                ? config.legacyDeviceTypeField === 21
                : config.deviceType === 'STD500'
        })
    const units = useQuery({
        queryKey: queryKeys.routesEditor.std500WorkingBaseUnits,
        queryFn: () => equipmentRepository.getUnits(),
        enabled: sourceRequired,
        retry: false,
    })
    const sources = useQuery({
        queryKey: queryKeys.routesEditor.std500WorkingBaseRoutes(Number(values.uid) || null),
        queryFn: () => routesRepository.getRoutes(Number(values.uid)),
        enabled: sourceRequired && !!values.uid,
        retry: false,
    })
    const types = useQuery({
        queryKey: queryKeys.routesEditor.types,
        queryFn: () => routesRepository.getTypes(),
        enabled: sourceRequired,
        retry: false,
    })
    function close() {
        if (loading || pending) return
        reset()
    }
    function reset() {
        setSelection(null)
        form.setValue('confirmed', false)
        form.clearErrors()
    }
    async function saveExact(
        exact: ExactStd500WorkingBasePlan,
        confirmed: boolean,
        verifyOnly = false,
    ) {
        if (!session || !(verifyOnly ? current() : canReplace())) return
        const attempt = {sessionId: session, exact, verifying: false, token: Symbol()}
        client.setQueryData(recoveryKey, attempt)
        function settle(next: PendingCopy | null) {
            if (
                client.getQueryData<PendingCopy | null>(recoveryKey)?.token === attempt.token &&
                useSessionStore.getState().sessionId === session
            )
                client.setQueryData(recoveryKey, next)
        }
        try {
            const saved = verifyOnly
                ? await std500WorkingBaseRepository.verify(exact, current, true)
                : await std500WorkingBaseRepository.apply(exact, confirmed, canReplace, current)
            if (!canWrite()) {
                settle({...attempt, verifying: true})
                return
            }
            await client.cancelQueries({
                queryKey: queryKeys.routesEditor.list(saved.uid, false),
                exact: true,
            })
            if (!canWrite()) {
                settle({...attempt, verifying: true})
                return
            }
            settle(null)
            reset()
            model.acceptExternalSave(saved)
            void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(saved.uid)})
            void client.invalidateQueries({queryKey: queryKeys.routesEditor.list(saved.uid, true)})
            toast.success('Маршрут загружен из рабочей базы.')
        } catch (error) {
            if (error instanceof RouteCopyVerificationMismatch) {
                await acceptCopyVerificationMismatch(client, exact.base, error, current)
                settle(null)
                if (canWrite()) {
                    reset()
                    toast.error(error.message)
                }
                return
            }
            settle(
                verifyOnly || error instanceof Std500WorkingBaseUncertainError
                    ? {...attempt, verifying: true}
                    : null,
            )
            if (error instanceof Std500WorkingBaseStaleError) setPlan()
            if (canWrite() && !(error instanceof RequestContextChangedError))
                toast.error(
                    error instanceof Error ? error.message : 'Не удалось сохранить маршрут.',
                )
        }
    }
    async function prepare() {
        if (
            !(await form.trigger(['uid', 'routeId'])) ||
            loading ||
            pending ||
            locked.current ||
            !canReplace()
        )
            return
        locked.current = true
        setReading(true)
        try {
            const fields = form.getValues()
            const source = (await routesRepository.getRoutes(Number(fields.uid))).find(
                (row) => row.id === Number(fields.routeId),
            )
            if (!source || !source.items.length)
                throw new Error('Выберите непустой маршрут источника.')
            if (source.routeTypeId !== model.draft.routeTypeId)
                throw new Error('В источнике выберите тот же вид маршрута.')
            if (exactCopySupported) {
                const exact = await std500WorkingBaseRepository.preview(
                    model.base,
                    source,
                    canReplace,
                )
                if (!canReplace()) return
                const outside = exact.preview.outOfRangeFulcrums
                if (outside.length) {
                    setPlan({exact, outside, count: exact.preview.sourceItemCount})
                    form.setValue('confirmed', false)
                } else await saveExact(exact, false)
                return
            }
            const numbers = await diezApi.request(
                {
                    iface: apiIfaces.unit,
                    method: apiMethods.getList,
                    where: `id = ${model.draft.uid}`,
                },
                (data) => resolveAggregateFulcrums(data, model.draft.uid).fulcrumNumbers,
            )
            const next = buildStd500WorkingBasePlan(source, numbers)
            if (!canReplace()) return
            if (next.outside.length) {
                setPlan(next)
                form.setValue('confirmed', false)
            } else {
                const result = await model.applyOperationAndSave({
                    ...next.mutation,
                    outOfRangeConfirmed: false,
                })
                if (!canWrite()) return
                if (result) close()
                else
                    toast.error(
                        'Не удалось подтвердить операцию СТД-500. Подробности указаны в редакторе.',
                    )
            }
        } catch (error) {
            if (canWrite())
                toast.error(
                    error instanceof Error ? error.message : 'Не удалось подготовить замену.',
                )
        } finally {
            locked.current = false
            setReading(false)
        }
    }
    async function apply() {
        if (!operation || loading || locked.current || !canWrite()) return
        if (pending && recovery) {
            locked.current = true
            setReading(true)
            try {
                await saveExact(pending.exact, false, true)
            } finally {
                locked.current = false
                setReading(false)
            }
            return
        }
        if (operationDisabled) return
        if (operation === 'correct-device-type' && correctionDisabled) return
        if (sourceRequired && (!(await form.trigger()) || !canReplace())) return
        if (sourceRequired && plan && 'exact' in plan) {
            if (plan.outside.length && !form.getValues('confirmed')) return
            if (locked.current) return
            locked.current = true
            setReading(true)
            try {
                await saveExact(plan.exact, plan.outside.length > 0)
            } finally {
                locked.current = false
                setReading(false)
            }
            return
        }
        const mutation =
            operation === 'working-base-replace'
                ? plan &&
                  'mutation' in plan && {
                      ...plan.mutation,
                      outOfRangeConfirmed: plan.outside.length > 0 && form.getValues('confirmed'),
                  }
                : {action: operation}
        if (!mutation) return
        const result =
            operation === 'working-base-replace' || operation === 'correct-device-type'
                ? await model.applyOperationAndSave(mutation)
                : await model.serverEditor.applyOperation(mutation)
        if (!canWrite()) return
        if (result) close()
        else
            toast.error('Не удалось подтвердить операцию СТД-500. Подробности указаны в редакторе.')
    }
    return {
        operation,
        plan,
        recovery,
        loading,
        workingBaseDisabled,
        operationDisabled,
        correctionDisabled,
        units,
        sources,
        types,
        values,
        uid: uid.field,
        routeId: routeId.field,
        confirmed: confirmed.field,
        errors: form.formState.errors,
        open: (next: Std500Operation) => {
            setSelection({operation: next, scope, session})
            form.reset()
        },
        selectUnit: (value: string) => {
            uid.field.onChange(value)
            form.setValue('routeId', '', {shouldValidate: false})
            form.clearErrors('routeId')
        },
        close,
        prepare,
        apply,
    }
}
