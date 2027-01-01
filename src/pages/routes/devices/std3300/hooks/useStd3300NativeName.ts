import {useQueryClient} from '@tanstack/react-query'
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {useController, useForm} from 'react-hook-form'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {ApiResponseError, queryKeys} from '@/shared/api'

import {useRouteProtection, type RouteNavigation} from '../../../hooks/useRouteProtection'
import {
    normalizeRouteFunctionDisplayName,
    routeFunctionDisplayNameLimit,
} from '../../../model/route-function-display-name'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {std3300RouteName, unwrap} from '../../../utils/utils'
import {readStd3300NativeNameRoute, saveStd3300NativeName} from '../api/std3300-native-name'

const nameLengthError = 'Имя функции должно содержать не более 20 символов.'

type NameDraft = {
    item: RouteItem
    scopeKey: string
    sessionId: symbol | null
    state: 'editing' | 'refresh' | 'blocked'
}

const itemBody = (item: RouteItem) => unwrap(item.measurementConfig)?.body ?? item.measurementConfig

const displayName = (body: ReturnType<typeof itemBody> | null) =>
    normalizeRouteFunctionDisplayName(body?.displayName)

/** Хранит ручное имя отдельно от черновика нативных параметров точки. */
export function useStd3300NativeName(
    route: MeasureRoute,
    item: RouteItem | null,
    routeNavigation: RouteNavigation,
    disabled: boolean,
) {
    const [draft, setDraft] = useState<NameDraft | null>(null)
    const [busy, setBusy] = useState(false)
    const locking = useRef(false)
    const scope = useRef<symbol | null>(null)
    const sessionId = useSessionStore((state) => state.sessionId)
    const scopeKey = JSON.stringify([route.uid, route.id, item?.id])
    useLayoutEffect(() => {
        scope.current = Symbol()
        return () => {
            scope.current = null
        }
    }, [scopeKey, sessionId])
    const client = useQueryClient()
    const body = item && itemBody(item)
    const active = draft?.scopeKey === scopeKey && draft.sessionId === sessionId ? draft : null
    if (draft && !active) setDraft(null)
    const baseBody = active && itemBody(active.item)
    const {control, handleSubmit, reset} = useForm<{name: string | null}>({
        defaultValues: {name: null},
    })
    const {field, fieldState} = useController({
        name: 'name',
        control,
        rules: {
            validate: (name) =>
                (normalizeRouteFunctionDisplayName(name)?.length ?? 0) <=
                    routeFunctionDisplayNameLimit || nameLengthError,
        },
    })
    const dirty =
        !!active &&
        (active.state !== 'editing' ||
            normalizeRouteFunctionDisplayName(field.value) !== displayName(baseBody))
    const supported =
        typeof body?.deviceType === 'string' &&
        body.deviceType.toUpperCase() === 'STD3300' &&
        (body.inputKind === 'Signal' || body.inputKind === 'Scalar')
    const cancel = () => setDraft(null)
    useEffect(() => {
        if (!active) reset()
    }, [active, reset])
    useRouteProtection(routeNavigation, dirty, busy, dirty, busy, dirty || busy)

    const readOnly = disabled || !supported || active?.state === 'blocked'
    const canSave = dirty && !busy && !readOnly

    async function save({name}: {name: string | null}) {
        const requestScope = scope.current
        if (!active || locking.current || !canSave || !sessionId || !requestScope) return
        const isCurrent = () =>
            scope.current === requestScope && useSessionStore.getState().sessionId === sessionId
        const listKey = queryKeys.routesEditor.list(route.uid, false)

        async function publish(verified: MeasureRoute) {
            if (!isCurrent()) return false
            await client.cancelQueries({queryKey: listKey, exact: true}, {revert: false})
            if (!isCurrent()) return false
            client.setQueryData<MeasureRoute[]>(listKey, (routes = []) =>
                routes.some((row) => row.id === verified.id)
                    ? routes.map((row) => (row.id === verified.id ? verified : row))
                    : [...routes, verified],
            )
            return true
        }

        async function refresh(base: NameDraft, writeConfirmed = false) {
            try {
                const verified = await readStd3300NativeNameRoute(route, isCurrent)
                const current = verified.items.find(({id}) => id === base.item.id)
                const currentBody = current && itemBody(current)
                if (
                    current &&
                    currentBody &&
                    typeof currentBody.deviceType === 'string' &&
                    currentBody.deviceType.toUpperCase() === 'STD3300' &&
                    currentBody.inputKind === itemBody(base.item).inputKind
                ) {
                    if (!(await publish(verified))) return
                    const currentName = displayName(currentBody)
                    if (normalizeRouteFunctionDisplayName(name) === currentName) {
                        void client.invalidateQueries({
                            queryKey: queryKeys.routesEditor.std3300Native.route(
                                route.uid,
                                route.id,
                            ),
                        })
                        cancel()
                        toast.success(
                            writeConfirmed
                                ? 'Имя функции СТД-3300 сохранено.'
                                : 'Имя функции СТД-3300 уже совпадает с сохранённым.',
                        )
                        return
                    }
                    setDraft({...base, item: current, state: 'editing'})
                    const label = currentName ?? std3300RouteName(currentBody)
                    toast.warning(
                        label
                            ? `Сохранённое имя — «${label}». Проверьте свой вариант и снова нажмите «Сохранить».`
                            : 'Сохранённое имя удалено. Проверьте свой вариант и снова нажмите «Сохранить».',
                    )
                } else if (await publish(verified)) {
                    setDraft({...base, state: 'blocked'})
                    toast.warning(
                        'Состав или тип функции СТД-3300 изменился. Отмените черновик имени.',
                    )
                }
            } catch {
                if (!isCurrent()) return
                setDraft({...base, state: 'refresh'})
                toast.error(
                    'Не удалось получить текущее имя функции СТД-3300. Повторите обновление.',
                )
            }
        }

        locking.current = true
        setBusy(true)
        try {
            if (active.state === 'refresh') {
                await refresh(active)
                return
            }
            await saveStd3300NativeName(route, active.item, name, isCurrent)
            if (isCurrent()) await refresh(active, true)
        } catch (error) {
            if (!isCurrent()) return
            if (!(error instanceof ApiResponseError)) {
                setDraft({...active, state: 'refresh'})
                toast.error('Ответ на сохранение имени не получен. Обновите имя для проверки.')
                return
            }
            if (error.message.includes('STD3300_DISPLAY_NAME_STALE')) {
                await refresh(active)
                return
            }
            toast.error(
                error instanceof Error
                    ? error.message
                    : 'Не удалось сохранить имя функции СТД-3300.',
            )
            void client.invalidateQueries({queryKey: listKey})
        } finally {
            locking.current = false
            setBusy(false)
        }
    }

    return {
        field: {
            ...field,
            value: active ? field.value : displayName(body),
            onChange: (name: string) => {
                if (!item || readOnly) return
                if (!active) setDraft({item, scopeKey, sessionId, state: 'editing'})
                field.onChange(name)
            },
        },
        invalid: fieldState.invalid,
        dirty,
        busy,
        readOnly,
        canSave,
        saveLabel: active?.state === 'refresh' ? 'Обновить имя' : undefined,
        save: () => handleSubmit(save, () => toast.warning(nameLengthError))(),
        cancel,
    }
}
