import {screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods} from '@/shared/api'

import {parseRoutes} from '../../../api/parsers'
import {standardPreviewRepository} from '../../../api/standard-preview-repository'
import {openStd500, requests, savedEditorRoute} from '../../../Tests/editor-flow-fixture'

afterEach(() => toast.dismiss())

test('ошибка стандартного маршрута видна в тосте с причиной и не записывает данные', async () => {
    const problem = 'Не найден вал опоры №3. Проверьте её привязку в конфигурации агрегата.'
    vi.spyOn(standardPreviewRepository, 'generate').mockRejectedValue(new Error(problem))
    await openStd500()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    const title = await screen.findByText('Не удалось сформировать стандартный маршрут')
    const notice = title.closest<HTMLElement>('[data-sonner-toast]')!
    expect(within(notice).getByText(problem)).toBeVisible()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(requests.some((row) => row.method === apiMethods.std500RouteSaveRequest)).toBe(false)
})

test('серверные предупреждения стандартного маршрута видны в тосте', async () => {
    const warning = 'Проверьте параметры источника для опоры 3.'
    vi.spyOn(standardPreviewRepository, 'generate').mockResolvedValue({
        ...parseRoutes([savedEditorRoute], 12)[0]!,
        warnings: [warning],
    })
    await openStd500()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    const title = await screen.findByText('Стандартный маршрут сформирован с предупреждениями')
    const notice = title.closest<HTMLElement>('[data-sonner-toast]')!
    expect(within(notice).getByText(warning)).toBeVisible()
    await screen.findByText('Маршрут сохранён.')
    expect(requests.some((row) => row.method === apiMethods.std500RouteSaveRequest)).toBe(true)
})
