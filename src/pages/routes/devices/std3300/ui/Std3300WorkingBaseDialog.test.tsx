import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {equipmentRepository} from '@/features/equipment-tree/api/equipment-repository'

import {parseRoutes} from '../../../api/parsers'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import {wireRoute} from '../../../Tests/fixtures'
import {std3300WorkingBase} from '../api/std3300-working-base'
import {Std3300WorkingBaseDialog} from './Std3300WorkingBaseDialog'

const shown = parseRoutes([wireRoute], 12)[0]!
afterEach(() => {
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

test.each([[[] as number[]], [[3]]])(
    'загружает маршрут с опорами вне диапазона %s',
    async (outside) => {
        useSessionStore
            .getState()
            .setSession({user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'})
        vi.spyOn(equipmentRepository, 'getUnits').mockResolvedValue([
            {
                id: 'unit:13',
                sourceId: '13',
                name: 'Источник',
                parentId: null,
                order: 0,
                kind: 'unit',
            },
        ])
        const source = {...shown, id: 9, uid: 13, routeTypeId: 999, name: 'Чужой обход'}
        vi.spyOn(std3300WorkingBase, 'read').mockResolvedValue([source])
        const plan = {
            target: shown,
            source,
            items: [{id: -1, enabled: true, sortOrder: 0, measurementConfig: {}}],
            contract: {
                contractVersion: 2 as const,
                sourceUid: 13,
                sourceMeasureRouteId: 9,
                expectedTargetSemanticSha256: 'A'.repeat(64),
                expectedSourceSemanticSha256: 'B'.repeat(64),
                expectedSourceItemCount: 1,
                expectedTargetLegacyNumFulcrums: 1,
                outOfRangeSourceFulcrums: outside,
                outOfRangeConfirmed: false,
            },
        }
        vi.spyOn(std3300WorkingBase, 'prepare').mockResolvedValue(plan)
        const apply = vi.spyOn(std3300WorkingBase, 'apply').mockResolvedValue(shown)
        const accepted = vi.fn<() => boolean>().mockReturnValue(true)
        const page: Pick<RoutesPageModel, 'routeNavigation' | 'acceptSaved'> = {
            routeNavigation: {
                blocker: {
                    state: 'unblocked' as const,
                    location: undefined,
                    proceed: undefined,
                    reset: undefined,
                },
                setProtection: () => {},
                prepareTransition: () => async () => {},
            },
            acceptSaved: accepted,
        }
        const client = new QueryClient()
        render(
            <QueryClientProvider client={client}>
                <Std3300WorkingBaseDialog
                    route={shown}
                    page={page as RoutesPageModel}
                    disabled={false}
                    onActiveChange={() => {}}
                />
            </QueryClientProvider>,
        )
        const user = userEvent.setup()
        await user.click(screen.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'}))
        await waitFor(() =>
            expect(screen.getByRole('button', {name: 'Агрегат источника'})).toBeEnabled(),
        )
        await user.click(screen.getByRole('button', {name: 'Агрегат источника'}))
        await user.click(await screen.findByRole('option', {name: 'Источник'}))
        await waitFor(() =>
            expect(screen.getByRole('combobox', {name: 'Маршрут источника'})).toBeEnabled(),
        )
        await user.click(screen.getByRole('combobox', {name: 'Маршрут источника'}))
        await user.click(await screen.findByRole('option', {name: /Тип №/}))
        await user.click(screen.getByRole('button', {name: 'Загрузить маршрут'}))
        const needsConfirmation = outside.length > 0
        const confirmation = needsConfirmation
            ? await screen.findByRole<HTMLButtonElement>('button', {name: 'Заменить маршрут'})
            : null
        expect(confirmation?.disabled ?? false).toBe(needsConfirmation)
        expect(needsConfirmation ? apply.mock.calls.length : 0).toBe(0)
        if (confirmation) {
            await user.click(screen.getByRole('checkbox'))
            await user.click(confirmation)
        }
        await waitFor(() => expect(accepted).toHaveBeenCalledWith(shown, null))
        expect(apply).toHaveBeenCalledWith(plan, outside.length > 0, expect.any(Function))
        client.clear()
    },
)
