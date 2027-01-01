import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import type {DiagnosisRun} from '@/entities/diagnosis'
import {getProtocolFile} from '@/features/diagnosis-report/api/protocol-api'
import {apiMethods, diezApi, queryKeys} from '@/shared/api'

import {ProtocolTab} from './ProtocolTab'

vi.mock('@/features/diagnosis-report/api/protocol-api', () => ({
    getProtocolFile: vi.fn<typeof getProtocolFile>(),
}))

const date = '2026-04-08T10:22:10Z'
const run = {date, diagnosticRouteId: 701, comment: 'Первый'}
const button = (name: string | RegExp) => screen.getByRole('button', {name})
const row = (id: number) => button(new RegExp('№ ' + id + '$'))
const comment = () => screen.getByRole('textbox', {name: 'Комментарий к диагнозу'})

const history = queryKeys.home.diagnosisHistory(12)
async function setup(
    failId?: number,
    waitForChange?: Promise<void>,
    waitForHistory?: Promise<void>,
) {
    let rows: DiagnosisRun[] = [
        {...run, id: 51, isForecast: true},
        {...run, id: 50},
        {...run, id: 49, diagnosticRouteId: 702},
        {...run, id: 48},
        {date, id: 47, comment: 'Без привязки'},
    ]
    const changes: unknown[] = []
    const client = new QueryClient()
    if (waitForHistory) client.setQueryData(history, rows.slice(2))
    const reads = vi.fn<() => void>()
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method, data}, parse) => {
        if (method === apiMethods.getDiagnosisHistory) {
            reads()
            await waitForHistory
            return parse(rows.map((item) => ({...item, uid: 12})))
        }
        if (method === apiMethods.getProperties)
            return parse({id: 12, properties: {reportId: 3}, reportOptions: [{id: 3}]})
        if (method !== apiMethods.updateDiagnosisArchive) throw Error('Неожиданный запрос')
        changes.push(data)
        await waitForChange
        const change = data as {runId: number; action: string; comment: string}
        if (change.runId === failId) throw Error('Ошибка изменения')
        if (change.action === 'delete') rows = rows.filter((item) => item.id !== change.runId)
        else
            rows = rows.map((item) =>
                item.id === change.runId ? {...item, comment: change.comment} : item,
            )
        return parse({...change, deleted: true})
    })
    vi.mocked(getProtocolFile).mockReset().mockRejectedValue(Error('Тестовый ответ'))
    const actions = document.createElement('div')
    const router = createMemoryRouter([
        {path: '/', element: <ProtocolTab uid={12} actions={actions} />},
        {path: '/other', element: <p>Другая страница</p>},
    ])
    const view = render(
        <QueryClientProvider client={client}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    )
    view.container.append(actions)
    const user = userEvent.setup()
    await screen.findByRole('button', {name: /№ 49$/})
    const add = async (id: number, key = 'Control') => {
        await user.keyboard('{' + key + '>}')
        await user.click(row(id))
        await user.keyboard('{/' + key + '}')
    }
    return {user, changes, add, router, client, reads}
}

afterEach(() => vi.restoreAllMocks())

async function setupWithCache() {
    let finish!: () => void
    const reply = new Promise<void>((resolve) => {
        finish = resolve
    })
    const {user} = await setup(undefined, undefined, reply)
    return {user, finish}
}

test('После ошибки чтения можно обновить историю, сохранив черновик комментария', async () => {
    const {user, client} = await setup()
    await user.clear(comment())
    await user.type(comment(), 'Правка')

    await act(async () => {
        await expect(
            client.fetchQuery({
                queryKey: history,
                queryFn: () => Promise.reject(Error('Нет связи')),
                retry: false,
            }),
        ).rejects.toThrow('Нет связи')
    })
    expect(await screen.findByText('Не удалось загрузить историю')).toBeVisible()
    expect(comment()).toHaveValue('Правка')
    await user.click(button('Повторить'))
    await waitFor(() => expect(screen.queryByText('Не удалось загрузить историю')).toBeNull())
    expect(comment()).toHaveValue('Правка')
})

test('Отмена во время загрузки отменяет и автоматический выбор по ответу', async () => {
    const {user, finish} = await setupWithCache()
    expect(button('Отмена')).toBeEnabled()
    await user.click(button('Отмена'))
    finish()
    await screen.findByRole('button', {name: /№ 50$/})
    expect(button('Сформировать')).toBeDisabled()
})

test.each(['автоматически', 'вручную'] as const)(
    'История из кэша до ответа сервера. Выбор — %s',
    async (choice) => {
        const {user, finish} = await setupWithCache()
        if (choice === 'вручную') await user.click(row(49))
        finish()
        await screen.findByRole('button', {name: /№ 50$/})
        const id = choice === 'вручную' ? 49 : 50
        expect(row(id)).toHaveAttribute('aria-pressed', 'true')
        await user.click(button('Сформировать'))
        await waitFor(() =>
            expect(getProtocolFile).toHaveBeenCalledWith(id, 3, expect.any(AbortSignal)),
        )
    },
)

test('Пропавший из истории диагноз сохраняет черновик до явной отмены, в том числе при пустом архиве', async () => {
    const {user, client, changes} = await setup()
    const warning = vi.spyOn(toast, 'warning')
    await user.type(comment(), ' +')
    client.setQueryData<DiagnosisRun[]>(history, (rows) => rows?.filter(({id}) => id !== 50))
    await waitFor(() => expect(screen.queryByRole('button', {name: /№ 50$/})).toBeNull())
    await user.click(row(49))
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('№ 50'))
    expect(comment()).toHaveValue('Первый +')
    expect(button('Сформировать')).toBeDisabled()
    client.setQueryData(history, [])
    await screen.findByText('Сохранённые диагнозы не найдены')
    expect(comment()).toHaveValue('Первый +')
    await user.click(button('Отмена'))
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(changes).toEqual([])
})

test('После возвращения записи сохраняется исходная правка по её ID и маршруту', async () => {
    const {user, client, changes} = await setup()
    const rows = client.getQueryData(history)
    await user.type(comment(), ' +')
    client.setQueryData(history, [])
    await screen.findByText('Сохранённые диагнозы не найдены')
    expect(comment()).toHaveValue('Первый +')
    client.setQueryData(history, rows)
    await user.click(await screen.findByRole('button', {name: /№ 49$/}))
    await waitFor(() => expect(row(49)).toHaveAttribute('aria-pressed', 'true'))
    expect(changes).toEqual([
        {uid: 12, diagnosticRouteId: 701, runId: 50, action: 'comment', comment: 'Первый +'},
    ])
})

test('Выбирается последний диагноз, пропуская прогноз. Отмена снимает выбор до нового открытия', async () => {
    const {user} = await setup()
    expect(row(50)).toHaveAttribute('aria-pressed', 'true')
    expect(comment()).toHaveValue('Первый')
    await user.click(button('Отмена'))
    expect(button('Сформировать')).toBeDisabled()
    expect(row(50)).toHaveAttribute('aria-pressed', 'false')
})

test('Протокол сохранённого прогноза использует его ID и назначенную форму без изменения архива', async () => {
    const {user, changes} = await setup()
    await user.click(row(51))
    expect(row(51)).toHaveTextContent('Прогноз')
    await user.click(button('Сформировать'))
    await waitFor(() =>
        expect(getProtocolFile).toHaveBeenCalledWith(51, 3, expect.any(AbortSignal)),
    )
    expect(getProtocolFile).toHaveBeenCalledTimes(1)
    expect(changes).toEqual([])
})

test('Двойной щелчок на другой записи за то же время запрашивает ровно один PDF по её ID', async () => {
    const {user} = await setup()
    await user.dblClick(row(49))
    await waitFor(() =>
        expect(getProtocolFile).toHaveBeenCalledWith(49, 3, expect.any(AbortSignal)),
    )
    expect(getProtocolFile).toHaveBeenCalledTimes(1)
})

test('Двойной щелчок дожидается сохранения предыдущего комментария и открывает выбранный ID', async () => {
    let finish!: () => void
    const saved = new Promise<void>((resolve) => {
        finish = resolve
    })
    const {user, changes} = await setup(undefined, saved)
    await user.type(comment(), ' +')
    await user.dblClick(row(48))
    expect(changes).toEqual([
        {uid: 12, diagnosticRouteId: 701, runId: 50, action: 'comment', comment: 'Первый +'},
    ])
    expect(getProtocolFile).not.toHaveBeenCalled()
    finish()
    await waitFor(() =>
        expect(getProtocolFile).toHaveBeenCalledWith(48, 3, expect.any(AbortSignal)),
    )
    expect(getProtocolFile).toHaveBeenCalledTimes(1)
})

test('Ctrl выделяет отдельные диагнозы, повторный Ctrl снимает выделение, удаляются только подтверждённые ID', async () => {
    const {user, add, changes, reads} = await setup()
    await add(48)
    expect(row(50)).toHaveAttribute('aria-pressed', 'true')
    expect(button('Сформировать')).toBeDisabled()
    await add(48)
    expect(button('Сформировать')).toBeEnabled()
    await add(49)
    await user.click(button('Удалить выбранные диагнозы'))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('№ 50')
    expect(dialog).toHaveTextContent('№ 49')
    expect(dialog).not.toHaveTextContent('№ 48')
    expect(changes).toEqual([])
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(changes).toEqual([])
    await user.click(button('Удалить выбранные диагнозы'))
    await user.click(button('Удалить'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(changes).toEqual([
        {uid: 12, diagnosticRouteId: 701, runId: 50, action: 'delete'},
        {uid: 12, diagnosticRouteId: 702, runId: 49, action: 'delete'},
    ])
    expect(row(48)).toBeVisible()
    expect(reads).toHaveBeenCalledTimes(2)
    expect(button('Сформировать')).toBeDisabled()
})

test('Shift выделяет диапазон. При сбое второго удаления третий диагноз остаётся выделенным', async () => {
    const {user, add, changes, reads} = await setup(49)
    const warning = vi.spyOn(toast, 'warning')
    await add(48, 'Shift')
    expect(row(49)).toHaveAttribute('aria-pressed', 'true')
    await user.click(button('Удалить выбранные диагнозы'))
    await user.click(button('Удалить'))
    await waitFor(() => expect(warning).toHaveBeenCalled())
    expect(changes).toHaveLength(2)
    expect(reads).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', {name: /№ 50$/})).toBeNull()
    for (const id of [49, 48]) expect(row(id)).toHaveAttribute('aria-pressed', 'true')
})

test('Без маршрута доступны комментарий и PDF, но нет правок и удаления, включая смешанное выделение', async () => {
    const {user, add, changes} = await setup()
    await user.click(row(47))
    expect(screen.getByText('Без привязки')).toBeVisible()
    expect(screen.getByText(/без маршрута/i)).toBeVisible()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('button', {name: 'Удалить диагноз'})).toBeNull()
    await user.click(button('Сформировать'))
    await waitFor(() =>
        expect(getProtocolFile).toHaveBeenCalledWith(47, 3, expect.any(AbortSignal)),
    )
    await add(49)
    expect(button('Удалить выбранные диагнозы')).toBeDisabled()
    expect(changes).toEqual([])
})

test('Смена агрегата и раздела защищает черновик, не меняет его при отказе и позволяет уйти без записи', async () => {
    const {user, router, changes} = await setup()
    await user.type(comment(), ' +')
    const unload = new Event('beforeunload', {cancelable: true})
    window.dispatchEvent(unload)
    expect(unload.defaultPrevented).toBe(true)
    await act(() => router.navigate('/?node=unit:2'))
    await user.click(button('Остаться'))
    expect(router.state.location.search).toBe('')
    expect(comment()).toHaveValue('Первый +')
    await act(() => router.navigate('/other'))
    await user.click(button('Перейти без сохранения'))
    expect(await screen.findByText('Другая страница')).toBeVisible()
    expect(changes).toEqual([])
})

test('Ошибка записи оставляет комментарий на экране и отменяет переход', async () => {
    const {user, router} = await setup(50)
    await user.type(comment(), ' +')
    await act(() => router.navigate('/other'))
    await user.click(button('Сохранить и перейти'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(comment()).toHaveValue('Первый +')
    expect(router.state.location.pathname).toBe('/')
})
