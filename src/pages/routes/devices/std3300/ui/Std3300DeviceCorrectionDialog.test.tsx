import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'

import {parseRoutes} from '../../../api/parsers'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import {wireRoute} from '../../../Tests/fixtures'
import {std3300DeviceCorrection} from '../api/std3300-device-correction'
import type {Std3300CorrectionPlan} from '../model/std3300-device-correction'
import {Std3300DeviceCorrectionDialog} from './Std3300DeviceCorrectionDialog'

afterEach(() => {
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

test('показывает удаляемые функции и записывает коррекцию только после подтверждения', async () => {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'})
    const shown = parseRoutes([wireRoute], 12)[0]!
    const plan: Std3300CorrectionPlan = {
        base: shown,
        items: [],
        removedItemIds: [91],
        contract: {
            contractVersion: 1,
            expectedExistingSemanticSha256: 'A'.repeat(64),
            expectedExistingItemCount: 1,
            expectedPlannedSemanticSha256: 'B'.repeat(64),
            expectedPlannedItemCount: 0,
            routeState: 'ForeignDefined',
            confirmationRequired: true,
            deviceTypeConfirmed: false,
        },
    }
    vi.spyOn(std3300DeviceCorrection, 'prepare').mockResolvedValue(plan)
    const apply = vi.spyOn(std3300DeviceCorrection, 'apply').mockResolvedValue(shown)
    const accepted = vi.fn<() => boolean>().mockReturnValue(true)
    const page: Pick<RoutesPageModel, 'routeNavigation' | 'acceptSaved'> = {
        routeNavigation: {
            blocker: {
                state: 'unblocked',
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
            <Std3300DeviceCorrectionDialog
                route={shown}
                page={page as RoutesPageModel}
                disabled={false}
                onActiveChange={() => {}}
            />
        </QueryClientProvider>,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Привести маршрут к выбранному прибору'}))
    expect(await screen.findByText(/функции № 91/)).toBeVisible()
    expect(apply).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(apply).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', {name: 'Привести маршрут к выбранному прибору'}))
    await user.click(await screen.findByRole('button', {name: 'Применить коррекцию'}))
    await waitFor(() => expect(accepted).toHaveBeenCalledWith(shown, null))
    expect(apply).toHaveBeenCalledWith(plan, expect.any(Function))
    client.clear()
})

test('закрытая коррекция не дублирует диалог перехода, заблокированного другой операцией', () => {
    const route = parseRoutes([wireRoute], 12)[0]!
    const page: Pick<RoutesPageModel, 'routeNavigation'> = {
        routeNavigation: {
            blocker: {
                state: 'blocked',
                location: {pathname: '/database', search: '', hash: '', state: null, key: 'test'},
                proceed: () => {},
                reset: () => {},
            },
            setProtection: () => {},
            prepareTransition: () => async () => {},
        },
    }
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Std3300DeviceCorrectionDialog
                route={route}
                page={page as RoutesPageModel}
                disabled
                onActiveChange={() => {}}
            />
        </QueryClientProvider>,
    )
    expect(
        screen.queryByRole('dialog', {name: 'Есть несохранённые изменения'}),
    ).not.toBeInTheDocument()
})
