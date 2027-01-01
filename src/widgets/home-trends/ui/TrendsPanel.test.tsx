import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'

import {forecastTrends} from '../api/trend-forecast'
import {TrendsPanel} from './TrendsPanel'

vi.mock('../api/trend-forecast', () => ({forecastTrends: vi.fn<typeof forecastTrends>()}))

vi.mock('../api/trends-repository', () => ({
    getTrendHistory: async () =>
        [1, 2, 3].map((id) => ({
            id,
            date: '2025-01-0' + id,
            legacyDParams: (id === 1 ? [1, 2, 3] : [1, 2]).map((pointNo) => ({
                rowKind: 'Physical',
                name: 'Вибро',
                isVibration: true,
                pointNo,
                targetNo: 0,
                blockName: 'Блок',
                procScheme: 1,
                value: pointNo,
            })),
        })),
    getTrendDefects: async () => [],
}))
vi.mock('./TrendChart', () => ({
    TrendChart: ({
        series,
        forecasts,
    }: {
        series: Array<{label: string}>
        forecasts?: Map<string, unknown>
    }) => (
        <button type="button" aria-label="График трендов по времени">
            <span aria-label="Прогнозы">{forecasts?.size ?? 0}</span>
            <span aria-label="Выбранные ряды">{series.map((item) => item.label).join(', ')}</span>
        </button>
    ),
}))

describe('TrendsPanel', () => {
    beforeEach(() => {
        localStorage.clear()
        useSessionStore.setState({user: {id: 7, login: 'operator', name: 'Оператор'}})
    })
    it('рассчитывает прогноз по флажку, не повторяет запрос для СКЗ и игнорирует запоздалый результат', async () => {
        localStorage.setItem(
            'diez.workspace.7.trends',
            JSON.stringify({
                start: '2024-01-01',
                end: '2025-12-31',
                selectedSupports: [1, 2],
            }),
        )
        let complete!: (result: Awaited<ReturnType<typeof forecastTrends>>) => void
        vi.mocked(forecastTrends)
            .mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        complete = resolve
                    }),
            )
            .mockResolvedValueOnce(new Map())
        const user = userEvent.setup()
        render(
            <QueryClientProvider client={new QueryClient()}>
                <TrendsPanel uid={1} />
            </QueryClientProvider>,
        )
        await user.click(await screen.findByRole('checkbox', {name: 'Вибро 1'}))
        const toggle = screen.getByRole('checkbox', {name: 'Показывать прогноз'})
        expect(toggle).not.toBeChecked()
        expect(forecastTrends).not.toHaveBeenCalled()
        await user.click(toggle)
        await waitFor(() => expect(forecastTrends).toHaveBeenCalledTimes(1))
        await user.click(screen.getByRole('checkbox', {name: 'Показывать СКЗ'}))
        expect(forecastTrends).toHaveBeenCalledTimes(1)
        await user.click(screen.getByRole('checkbox', {name: 'Вибро 2'}))
        expect(
            await screen.findByText('Прогноз недоступен для выбранных рядов'),
        ).toBeInTheDocument()
        expect(vi.mocked(forecastTrends).mock.calls[0]?.[3]?.aborted).toBe(true)
        complete(new Map([['old', {points: []}]]))
        await user.click(toggle)
        expect(screen.queryByText('Прогноз недоступен для выбранных рядов')).toBeNull()
        expect(screen.getByLabelText('Прогнозы')).toHaveTextContent('0')
        expect(forecastTrends).toHaveBeenCalledTimes(2)
        expect(vi.mocked(forecastTrends).mock.calls[1]?.[3]?.aborted).toBe(true)
    })
    it('восстанавливает прогноз и интервал, выделяет дефекты после вибрации', async () => {
        localStorage.setItem(
            'diez.workspace.7.trends',
            JSON.stringify({
                start: '2024-01-01',
                end: '2025-12-31',
                showForecast: true,
                forecastDays: 4,
                selectedSupports: [1],
                selected: [JSON.stringify(['Вибро', 1, 0, 'Блок'])],
            }),
        )
        vi.mocked(forecastTrends).mockResolvedValueOnce(new Map())
        const user = userEvent.setup()
        const client = new QueryClient()
        const view = render(
            <QueryClientProvider client={client}>
                <TrendsPanel uid={1} />
            </QueryClientProvider>,
        )
        await waitFor(() =>
            expect(forecastTrends).toHaveBeenCalledWith(
                1,
                expect.any(Array),
                4,
                expect.any(AbortSignal),
            ),
        )
        expect(screen.getByLabelText('Показывать прогноз')).toBeChecked()
        await user.click(screen.getByRole('combobox', {name: 'Группа'}))
        const groups = await screen.findAllByRole('option')
        expect(groups[0]).toHaveTextContent('Вибрация')
        expect(groups[1]).toHaveTextContent('Дефекты')
        expect(groups[1]).toHaveClass('font-semibold')
        expect(client.getMutationCache().getAll()).toHaveLength(1)
        view.unmount()
        await waitFor(() => expect(client.getMutationCache().getAll()).toHaveLength(0), {
            timeout: 2500,
        })
    })
    it('не запрашивает короткий ряд и восстанавливает настройку при выборе подходящего', async () => {
        localStorage.setItem(
            'diez.workspace.7.trends',
            JSON.stringify({
                start: '2024-01-01',
                end: '2025-12-31',
                selectedSupports: [1, 3],
                showForecast: true,
            }),
        )
        const request = vi.mocked(forecastTrends).mockClear().mockResolvedValueOnce(new Map())
        const user = userEvent.setup()
        render(
            <QueryClientProvider client={new QueryClient()}>
                <TrendsPanel uid={1} />
            </QueryClientProvider>,
        )
        const short = await screen.findByRole('checkbox', {name: 'Вибро 3'})
        const toggle = screen.getByRole('checkbox', {name: 'Показывать прогноз'})
        expect(toggle).toBeDisabled()
        await user.click(short)
        expect(toggle).toBeDisabled()
        expect(toggle).not.toBeChecked()
        expect(toggle).toHaveAccessibleDescription(/три/i)
        expect(request).not.toHaveBeenCalled()
        await user.click(screen.getByRole('checkbox', {name: 'Вибро 1'}))
        await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
        expect(request.mock.calls[0]?.[1]).toHaveLength(1)
        expect(toggle).toBeChecked()
        expect(toggle).toBeEnabled()
    })
    it('позволяет выбрать опору клавиатурой', async () => {
        localStorage.setItem(
            'diez.workspace.7.trends',
            JSON.stringify({start: '2024-01-01', end: '2025-12-31'}),
        )
        const user = userEvent.setup()
        render(
            <QueryClientProvider client={new QueryClient()}>
                <TrendsPanel uid={1} />
            </QueryClientProvider>,
        )
        await user.click(await screen.findByRole('button', {name: 'Опоры'}))
        await user.keyboard('{ArrowDown}{Enter}')
        expect(screen.getByRole('button', {name: /Убрать опору/})).toBeInTheDocument()
    })
    it('сворачивает панель по H и не перехватывает ввод в поле', async () => {
        localStorage.setItem(
            'diez.workspace.7.trends',
            JSON.stringify({start: '2024-01-01', end: '2025-12-31'}),
        )
        const user = userEvent.setup()
        render(
            <QueryClientProvider client={new QueryClient()}>
                <TrendsPanel uid={1} />
            </QueryClientProvider>,
        )
        const toggle = await screen.findByRole('button', {name: 'Свернуть параметры'})
        await user.keyboard('h')
        expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await waitFor(() =>
            expect(screen.getByRole('button', {name: 'График трендов по времени'})).toHaveFocus(),
        )
        await user.keyboard('h')
        expect(toggle).toHaveAttribute('aria-expanded', 'true')
        const input = document.createElement('input')
        document.body.append(input)
        input.focus()
        await user.keyboard('h')
        expect(toggle).toHaveAttribute('aria-expanded', 'true')
        input.remove()
        const external = document.createElement('button')
        document.body.append(external)
        external.focus()
        await user.keyboard('h')
        expect(external).toHaveFocus()
        external.remove()
    })
    it('показывает показатели и выбранные ряды разных опор', async () => {
        localStorage.setItem(
            'diez.workspace.7.trends',
            JSON.stringify({start: '2024-01-01', end: '2025-12-31'}),
        )
        const user = userEvent.setup()
        render(
            <QueryClientProvider client={new QueryClient()}>
                <TrendsPanel uid={1} />
            </QueryClientProvider>,
        )
        await user.click(await screen.findByRole('button', {name: 'Опоры'}))
        await user.click(screen.getByRole('option', {name: 'Опора 1'}))
        await user.keyboard('{Shift>}')
        await user.click(screen.getByRole('option', {name: 'Опора 3'}))
        await user.keyboard('{/Shift}')
        expect(screen.getByRole('button', {name: 'Убрать опору 2'})).toBeInTheDocument()
        await user.click(screen.getByRole('button', {name: 'Опоры'}))
        const firstCheckbox = screen.getByRole('checkbox', {name: 'Вибро 1'})
        firstCheckbox.focus()
        await user.keyboard(' ')
        expect(firstCheckbox).toHaveFocus()
        expect(firstCheckbox).toBeChecked()
        await user.keyboard(' ')
        expect(firstCheckbox).not.toBeChecked()
        const firstLabel = screen.getByRole('checkbox', {name: 'Вибро 1'}).closest('label')!
        expect(firstLabel).toHaveClass('w-full', 'py-2', 'px-2')
        await user.click(firstLabel)
        expect(screen.getByRole('checkbox', {name: 'Вибро 1'})).toBeChecked()
        expect(screen.getByRole('button', {name: 'График трендов по времени'})).toHaveFocus()
        await user.keyboard('{Shift>}')
        await user.click(screen.getByRole('checkbox', {name: 'Вибро 3'}))
        await user.keyboard('{/Shift}')
        expect(screen.getByRole('checkbox', {name: 'Вибро 2'})).toBeChecked()
        expect(screen.getByLabelText('Выбранные ряды')).toHaveTextContent('Вибро 1-1')
        expect(screen.getByLabelText('Выбранные ряды')).toHaveTextContent('Вибро 3-1')
        await user.keyboard('{Control>}')
        await user.click(screen.getByRole('checkbox', {name: 'Вибро 2'}))
        await user.keyboard('{/Control}')
        expect(screen.getByRole('checkbox', {name: 'Вибро 2'})).not.toBeChecked()
        await user.click(screen.getByRole('button', {name: 'Убрать опору 1'}))
        expect(screen.getByLabelText('Выбранные ряды')).not.toHaveTextContent('Вибро 1-1')
        expect(screen.getByLabelText('Выбранные ряды')).toHaveTextContent('Вибро 3-1')
    })

    it('показывает единое поле периода', () => {
        localStorage.removeItem('diez.workspace.7.trends')
        render(
            <QueryClientProvider client={new QueryClient()}>
                <TrendsPanel uid={1} />
            </QueryClientProvider>,
        )
        expect(screen.getByRole('button', {name: 'Период'})).toBeInTheDocument()
    })
})
