import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

import {routesRepository} from '../../../api/routes-repository'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {fingerprint} from '../../../utils/utils'
import {
    RouteFunctionStaleError,
    RouteFunctionUncertainError,
    routeFunctionEditorRepository,
    type RouteFunctionPlan,
    type RouteFunctionRawRoute,
} from '../api/route-function-editor-repository'
import {matchesDisplayedRoute} from '../utils/manual-route-readback'
import type {ManualRouteFunctionProfile} from './useManualRouteFunctionEditor'

type PendingEdit = {sessionId: symbol; plan: RouteFunctionPlan; token: symbol}

/** Читает, подготавливает и подтверждает запись функций маршрута. */
export function useManualRouteFunctionPersistence<Fields extends {fulcrumNo: number}>({
    route,
    page,
    profile,
    current,
    sameSession,
    sessionId,
    clearCompletion,
}: {
    route: MeasureRoute
    page: RoutesPageModel
    profile: ManualRouteFunctionProfile<Fields>
    current: () => boolean
    sameSession: () => boolean
    sessionId: symbol | null
    clearCompletion: () => void
}) {
    const queryClient = useQueryClient()
    const recoveryKey = queryKeys.routesEditor.functionEditRecovery(route.uid, route.id)
    const {data: pending} = useQuery<PendingEdit | null>({
        queryKey: recoveryKey,
        queryFn: skipToken,
        gcTime: Infinity,
    })
    const recovery = pending?.sessionId === sessionId ? pending.plan : null

    async function refreshStaleRoute() {
        const refreshed = await page.routes.refetch()
        // Более свежий список уже в кэше. Не восстанавливаем поверх него промежуточный результат.
        if (refreshed.isSuccess) clearCompletion()
        if (sameSession())
            void queryClient.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
    }

    async function readSource(base: MeasureRoute) {
        const raw = await routeFunctionEditorRepository.read(route.uid, route.id, current)
        if (!current()) return null
        if (raw && matchesDisplayedRoute(raw, base, profile.code)) return raw
        await refreshStaleRoute()
        throw new Error('Сохранённая версия маршрута изменилась. Проверьте актуальные функции.')
    }

    async function previewEdit(raw: RouteFunctionRawRoute, id: number, fields: Fields) {
        const original = raw.items.find((row) => row.id === id)
        if (!original) throw new Error('Функция больше не существует.')
        const next = await routeFunctionEditorRepository.preview(
            route,
            profile.code,
            {action: 'edit', itemId: id, item: profile.updateItem(original, fields)},
            current,
        )
        if (!current()) return null
        const actual = await routeFunctionEditorRepository.read(route.uid, route.id, current)
        if (!current()) return null
        if (fingerprint(actual) !== fingerprint(raw)) {
            await refreshStaleRoute()
            throw new Error(
                'Маршрут изменился при подготовке правки. Проверьте актуальные функции.',
            )
        }
        return next
    }

    async function writePlan(candidate: RouteFunctionPlan, verifyOnly: boolean) {
        if (!sessionId || !current()) return null
        const existing = queryClient.getQueryData<PendingEdit | null>(recoveryKey)
        const savedEdit = existing?.sessionId === sessionId ? existing : null
        if (verifyOnly ? savedEdit?.plan !== candidate : !!savedEdit) return null
        const edit = savedEdit ?? {plan: candidate, sessionId, token: Symbol()}
        if (!verifyOnly) queryClient.setQueryData(recoveryKey, edit)
        function clearRecovery() {
            if (
                sameSession() &&
                queryClient.getQueryData<PendingEdit | null>(recoveryKey)?.token === edit.token
            )
                queryClient.setQueryData(recoveryKey, null)
        }

        try {
            const result = verifyOnly
                ? await routeFunctionEditorRepository.reconcile(candidate, current)
                : await routeFunctionEditorRepository.apply(candidate, current)
            if (!current()) return null
            const rows = await routesRepository.getRoutes(route.uid, current).catch(() => null)
            if (!current()) return null
            const saved = rows?.find((row) => row.id === route.id)
            if (
                !rows ||
                (result.route
                    ? !saved || !matchesDisplayedRoute(result.route, saved, profile.code)
                    : !!saved)
            )
                throw new RouteFunctionUncertainError(candidate)
            clearRecovery()
            return {
                saved: saved ?? null,
                raw: result.route,
                functionId: result.functionId,
                historyUnconfirmed: result.historyUnconfirmed,
            }
        } catch (error) {
            if (!verifyOnly && !(error instanceof RouteFunctionUncertainError)) clearRecovery()
            if (current() && error instanceof RouteFunctionStaleError) await refreshStaleRoute()
            throw error
        }
    }

    return {readSource, previewEdit, writePlan, recovery}
}
