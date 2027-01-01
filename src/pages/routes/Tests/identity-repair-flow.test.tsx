import {test} from 'vitest'

// UI-сценарий временно отключён вместе с компонентом IdentityRepair.
// oxlint-disable-next-line vitest/no-disabled-tests -- Сценарий отключён по решению пользователя; исходный тест сохранён ниже.
test.skip('показывает изменение до подтверждения и не записывает при отмене')

/*
import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'

import {prepareIdentityRepair, saveIdentityRepair} from '../api/identity-repair'
import {parseRoutes} from '../api/parsers'
import {IdentityRepair} from '../ui/IdentityRepair'
import {wireRoute} from './fixtures'

vi.mock('../api/identity-repair', () => ({
    prepareIdentityRepair: vi.fn<typeof prepareIdentityRepair>(),
    saveIdentityRepair: vi.fn<typeof saveIdentityRepair>(),
}))
const route = parseRoutes([wireRoute], 12)[0]!
beforeEach(() => vi.resetAllMocks())

test('показывает изменение до подтверждения и не записывает при отмене', async () => {
    vi.mocked(prepareIdentityRepair).mockResolvedValue({
        route,
        sha: 'a'.repeat(64),
        previousIdentity: '2',
        authoritativeIdentity: 'NEW',
        changedItems: 1,
        deviceWritePerformed: false,
        requiresDbSave: true,
        loadedDeviceBindingWillBeMarkedStale: true,
    })
    render(<IdentityRepair route={route} disabled={false} onSaved={vi.fn<() => void>()} />, {
        wrapper: AppProviders,
    })
    await userEvent.click(screen.getByRole('button', {name: 'Исправить идентификатор'}))
    expect(await screen.findByText('Станет: NEW')).toBeVisible()
    expect(saveIdentityRepair).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(saveIdentityRepair).not.toHaveBeenCalled()
})
*/
