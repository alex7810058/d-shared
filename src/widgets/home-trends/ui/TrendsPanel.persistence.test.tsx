import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'

import {TrendsPanel} from './TrendsPanel'

const {getTrendHistory, getTrendDefects} = vi.hoisted(() => ({
    getTrendHistory: vi.fn<typeof import('../api/trends-repository').getTrendHistory>(),
    getTrendDefects: vi.fn<typeof import('../api/trends-repository').getTrendDefects>(),
}))
vi.mock('../api/trends-repository', () => ({getTrendHistory, getTrendDefects}))
vi.mock('./TrendChart', () => ({
    TrendChart: ({series}: {series: Array<{label: string}>}) => (
        <div aria-label="Выбранные ряды">{series.map((item) => item.label).join(', ')}</div>
    ),
}))

const storageKey = 'diez.workspace.7.trends'
const parameterKey = JSON.stringify(['Вибро', 1, 0, 'Блок'])
const savedFilters = {
    start: '2024-01-01',
    end: '2025-12-31',
    group: 'Параметры U',
    showSmoothed: true,
    showForecast: false,
    forecastDays: 10,
    selectedSupports: [1],
    selected: [parameterKey],
}
const history = [
    {
        uid: 1,
        id: 1,
        date: '2025-01-01',
        legacyDParams: [
            {
                rowKind: 'Physical',
                name: 'Вибро',
                isVibration: true,
                pointNo: 1,
                targetNo: 0,
                blockName: 'Блок',
                procScheme: 1,
                value: 2,
            },
        ],
    },
]

function openPanel(uid = 1) {
    return render(
        <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
            <TrendsPanel uid={uid} />
        </QueryClientProvider>,
    )
}

beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    useSessionStore.setState({user: {id: 7, login: 'operator', name: 'Оператор'}})
    getTrendHistory.mockResolvedValue(history)
    getTrendDefects.mockResolvedValue([])
})

describe('сохранение фильтров трендов', () => {
    it('при закрытии панели отменяет чтение истории для выбранного периода', () => {
        localStorage.setItem(storageKey, JSON.stringify(savedFilters))
        const view = openPanel()
        const signal = getTrendHistory.mock.calls[0]?.[3]
        expect(signal?.aborted).toBe(false)
        view.unmount()
        expect(signal?.aborted).toBe(true)
    })

    it('различает ряды с разными единицами и запоминает выбор только одного из них', async () => {
        localStorage.setItem(storageKey, JSON.stringify(savedFilters))
        const row = history[0]!.legacyDParams[0]!
        getTrendHistory.mockResolvedValue([
            ...history,
            {
                ...history[0]!,
                id: 2,
                legacyDParams: null,
                trendParameters: [
                    {...row, unit: 'м/с²'},
                    {...row, unit: 'мм/с'},
                ],
            },
        ])
        const user = userEvent.setup()
        const view = openPanel()
        const speed = await screen.findByRole('checkbox', {name: 'Вибро 1, мм/с'})
        expect(speed).not.toBeChecked()
        await user.click(speed)
        const legend = screen.getByLabelText('Выбранные ряды')
        expect(legend).toHaveTextContent('Вибро 1-1 — Блок, мм/с')
        expect(legend).not.toHaveTextContent('м/с²')
        view.unmount()
        openPanel()
        expect(await screen.findByRole('checkbox', {name: 'Вибро 1, мм/с'})).toBeChecked()
        expect(screen.getByRole('checkbox', {name: 'Вибро 1, м/с²'})).not.toBeChecked()
        expect(screen.getByRole('checkbox', {name: 'Вибро 1'})).not.toBeChecked()
    })

    it('по умолчанию показывает СКЗ и запоминает отключение', async () => {
        localStorage.setItem(storageKey, JSON.stringify({...savedFilters, showSmoothed: undefined}))
        const user = userEvent.setup()
        const view = openPanel()
        const checkbox = await screen.findByRole('checkbox', {name: 'Показывать СКЗ'})
        const info = screen.getByRole('button', {name: 'Горячие клавиши графика'})
        const collapse = screen.getByRole('button', {name: 'Свернуть параметры'})
        expect(
            info.compareDocumentPosition(checkbox) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
        expect(
            checkbox.compareDocumentPosition(collapse) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
        expect(checkbox).toBeChecked()
        await user.click(screen.getByText('Показывать СКЗ'))
        expect(checkbox).not.toBeChecked()
        view.unmount()
        openPanel()
        expect(await screen.findByRole('checkbox', {name: 'Показывать СКЗ'})).not.toBeChecked()
    })

    it('восстанавливает период, группу, опоры и параметры и запоминает снятие выбора', async () => {
        localStorage.setItem(storageKey, JSON.stringify(savedFilters))
        const user = userEvent.setup()
        const view = openPanel()
        expect(await screen.findByRole('checkbox', {name: 'Вибро 1'})).toBeChecked()
        expect(screen.getByRole('combobox', {name: 'Группа'})).toHaveTextContent('Параметры U')
        expect(screen.getByRole('button', {name: 'Период'})).toHaveTextContent(
            '01.01.2024 — 31.12.2025',
        )
        expect(screen.getByLabelText('Выбранные ряды')).toHaveTextContent('Вибро 1-1')
        await user.click(screen.getByRole('checkbox', {name: 'Вибро 1'}))
        await waitFor(() =>
            expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({selected: []}),
        )
        view.unmount()
        openPanel()
        expect(await screen.findByRole('checkbox', {name: 'Вибро 1'})).not.toBeChecked()
    })

    it('удаляет отсутствующие опоры и параметры только после получения истории', async () => {
        const filters = {
            ...savedFilters,
            selectedSupports: [1, 9],
            selected: [parameterKey, 'removed'],
        }
        localStorage.setItem(storageKey, JSON.stringify(filters))
        let resolve!: (value: typeof history) => void
        getTrendHistory.mockReturnValue(
            new Promise<typeof history>((done) => {
                resolve = done
            }),
        )
        openPanel()
        expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual(filters)
        await act(async () => {
            resolve(history)
        })
        expect(await screen.findByRole('checkbox', {name: 'Вибро 1'})).toBeChecked()
        await waitFor(() =>
            expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual(savedFilters),
        )
    })

    it('сохраняет выбор при ошибке загрузки', async () => {
        localStorage.setItem(storageKey, JSON.stringify(savedFilters))
        getTrendHistory.mockRejectedValue(new Error('offline'))
        openPanel()
        await screen.findByText('Не удалось загрузить историю диагнозов')
        expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual(savedFilters)
    })

    it('сбрасывает выбор, если загруженная история пуста', async () => {
        localStorage.setItem(storageKey, JSON.stringify(savedFilters))
        getTrendHistory.mockResolvedValue([])
        openPanel()
        await screen.findByText('За выбранный период диагнозы не найдены')
        await waitFor(() =>
            expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual({
                ...savedFilters,
                selectedSupports: [],
                selected: [],
            }),
        )
    })

    it('проверяет сохранённые параметры при смене агрегата', async () => {
        localStorage.setItem(storageKey, JSON.stringify(savedFilters))
        const view = openPanel()
        expect(await screen.findByRole('checkbox', {name: 'Вибро 1'})).toBeChecked()
        getTrendHistory.mockResolvedValue([])
        view.rerender(
            <QueryClientProvider client={new QueryClient()}>
                <TrendsPanel uid={2} />
            </QueryClientProvider>,
        )
        await screen.findByText('За выбранный период диагнозы не найдены')
        await waitFor(() =>
            expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({
                selectedSupports: [],
                selected: [],
            }),
        )
    })

    it('восстанавливает выбранные состояния группы «Дефекты»', async () => {
        const key = JSON.stringify(['Дисбаланс', 'Блок', 1])
        localStorage.setItem(
            storageKey,
            JSON.stringify({
                ...savedFilters,
                group: 'Дефекты',
                selectedSupports: [],
                selected: [key, 'removed'],
            }),
        )
        getTrendDefects.mockResolvedValue([
            {
                uid: 1,
                id: 1,
                ts: '2025-01-01',
                legacyDiagnosisArchiveStates: [
                    {
                        diagnosisStateName: 'Дисбаланс',
                        diagnosisStateBlockName: 'Блок',
                        diagnosisStatePointNo: 1,
                        strength: 1,
                    },
                ],
            },
        ])
        openPanel()
        expect(await screen.findByRole('checkbox', {name: /Дисбаланс/})).toBeChecked()
        expect(getTrendHistory).not.toHaveBeenCalled()
        await waitFor(() =>
            expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({selected: [key]}),
        )
    })

    it('разделяет настройки пользователей, включая смену пользователя без перезагрузки', async () => {
        localStorage.setItem(storageKey, JSON.stringify(savedFilters))
        openPanel()
        expect(await screen.findByRole('checkbox', {name: 'Вибро 1'})).toBeChecked()
        act(() => useSessionStore.setState({user: {id: 8, login: 'other', name: 'Другой'}}))
        expect(screen.getByRole('button', {name: 'Период'})).toHaveTextContent('Начало — Конец')
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
        expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual(savedFilters)
        act(() => useSessionStore.setState({user: {id: 7, login: 'operator', name: 'Оператор'}}))
        expect(await screen.findByRole('checkbox', {name: 'Вибро 1'})).toBeChecked()
    })

    it.each(['{broken', JSON.stringify({...savedFilters, start: '2099-01-01', end: '2099-02-01'})])(
        'сбрасывает повреждённый или недопустимый период: %s',
        (value) => {
            localStorage.setItem(storageKey, value)
            openPanel()
            expect(screen.getByRole('button', {name: 'Период'})).toHaveTextContent('Начало — Конец')
            expect(getTrendHistory).not.toHaveBeenCalled()
        },
    )
})
