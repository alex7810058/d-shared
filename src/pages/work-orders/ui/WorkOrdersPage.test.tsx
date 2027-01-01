import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {test, afterEach, expect, vi} from 'vitest'

import {diagnosisRepository} from '@/entities/diagnosis'
import {getProtocolPdf, resolveReportId} from '@/pages/home'
import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

import {orderApi} from '../api/orders'
import {getRepairList} from '../api/repair-list'
import {WorkOrdersPage} from './WorkOrdersPage'

vi.mock('@/features/equipment-tree', () => ({
    useEquipmentSelection: () => ({
        tab: 'aggregates',
        state: 'ready',
        selectedPath: ['Цех', 'ЦН-1'],
        selected: {kind: 'unit', id: 'unit:8', sourceId: '8', name: 'ЦН-1'},
    }),
}))
vi.mock('@/pages/home', () => ({
    getProtocolPdf: vi.fn<() => void>(),
    resolveReportId: vi.fn<() => void>(),
}))
afterEach(() => vi.restoreAllMocks())

test('выбирает последний обычный диагноз, подтверждает автоподбор и отменяет удаление', async () => {
    const user = userEvent.setup()
    const source = {diagnosisStateId: 37, diagnosisArchiveOrder: 2}
    const date = '2026-12-01T10:00:00Z'
    vi.spyOn(diagnosisRepository, 'getHistory').mockResolvedValue([
        {date, id: 16, isForecast: true},
        {date, id: 15, active: false},
        {date, id: 14},
        {date, id: 13},
    ])
    vi.spyOn(diagnosisRepository, 'getById').mockResolvedValue({date, blocks: [], partial: false})
    const api = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        const data = {uid: 8, runId: 14}
        if (args.method === apiMethods.getDiagnosisRepairJobs) return parse({...data, items: []})
        if (args.method === apiMethods.previewDiagnosisRepairJobs)
            return parse({...data, items: [{code: '1.2', name: 'Проверить зазор', ...source}]})
        return parse(args.data)
    })
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    render(
        <QueryClientProvider client={client}>
            <WorkOrdersPage />
        </QueryClientProvider>,
    )
    expect(screen.getByRole('heading', {level: 1})).toHaveTextContent('ЦН-1')
    const picker = await screen.findByRole('button', {name: 'Просмотреть диагноз за другую дату'})
    expect(picker.textContent).toMatch(/^01\.12\.2026 \d\d:\d\d:\d\d$/)
    await user.click(picker)
    const first = screen.getByRole('button', {name: picker.textContent + ' · 1 из 2'})
    expect(first).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', {name: picker.textContent + ' · 2 из 2'}))
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(diagnosisRepository.getById).not.toHaveBeenCalledWith(
        8,
        expect.objectContaining({id: 13}),
    )
    await user.click(await screen.findByRole('button', {name: 'Сформировать автоматически'}))
    expect(await screen.findByText('Проверить зазор')).toBeVisible()
    expect(api.mock.calls.some(([a]) => a.method === apiMethods.updateDiagnosisRepairJobs)).toBe(
        false,
    )
    await user.click(screen.getByRole('button', {name: 'Применить автоподбор'}))
    await user.click(await screen.findByRole('button', {name: 'Изменить работу 1.2'}))
    const input = screen.getByRole('textbox')
    await user.clear(input)
    await user.type(input, 'Заменить вал')
    await user.click(screen.getByRole('button', {name: 'Сохранить изменения'}))
    expect(await screen.findByText('Заменить вал')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Удалить работу 1.2'}))
    await user.click(screen.getByRole('button', {name: 'Удалить из наряда'}))
    await waitFor(() => expect(screen.queryByText('Заменить вал')).toBeNull())
    await user.click(screen.getByRole('button', {name: 'Отменить последнее изменение'}))
    expect(await screen.findByText('Заменить вал')).toBeVisible()
    expect(api.mock.calls.at(-1)?.[0]).toMatchObject({
        iface: apiIfaces.diaes,
        method: apiMethods.updateDiagnosisRepairJobs,
        data: {
            uid: 8,
            runId: 14,
            expected: [],
            items: [{code: '1.2', name: 'Заменить вал', ...source}],
        },
    })
})

test('без включённого диагноза не запрашивает работы и не открывает наряд', async () => {
    const date = '2026-12-01T10:00:00Z'
    vi.spyOn(diagnosisRepository, 'getHistory').mockResolvedValue([
        {date, id: 15, active: false},
        {date, id: 16, active: true, isForecast: true},
    ])
    const read = vi
        .spyOn(diagnosisRepository, 'getById')
        .mockResolvedValue({date, blocks: [], partial: false})
    const api = vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('Неожиданный запрос'))
    render(
        <QueryClientProvider client={new QueryClient()}>
            <WorkOrdersPage />
        </QueryClientProvider>,
    )
    expect(await screen.findByText(/Для наряда нужен/)).toBeVisible()
    expect(read).not.toHaveBeenCalled()
    expect(api).not.toHaveBeenCalled()
})

test('при ошибке первой загрузки не открывает наряд из устаревшего кэша', async () => {
    const date = '2026-12-01T10:00:00Z'
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    client.setQueryData(queryKeys.home.diagnosisHistory(8), [{id: 44, date, active: true}])
    vi.spyOn(diagnosisRepository, 'getHistory').mockRejectedValue(new Error('Ошибка обновления'))
    const read = vi
        .spyOn(diagnosisRepository, 'getById')
        .mockResolvedValue({date, blocks: [], partial: false})
    const api = vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('Неожиданный запрос'))
    render(
        <QueryClientProvider client={client}>
            <WorkOrdersPage />
        </QueryClientProvider>,
    )
    expect(await screen.findByText('Не удалось получить историю диагнозов')).toBeVisible()
    expect(read).not.toHaveBeenCalled()
    expect(api).not.toHaveBeenCalled()
})

test('при печати явно отличает ручную строку от результата автоподбора с тем же текстом', async () => {
    const user = userEvent.setup()
    const date = '2026-12-01T10:00:00Z'
    const job = {code: '1.2', name: 'Проверить зазор'}
    const linked = {...job, diagnosisStateId: 21, diagnosisArchiveOrder: 1}
    vi.spyOn(diagnosisRepository, 'getHistory').mockResolvedValue([{date, id: 14}])
    vi.spyOn(diagnosisRepository, 'getById').mockResolvedValue({date, blocks: [], partial: false})
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({uid: 8, runId: 14, items: [job, linked]}),
    )
    vi.mocked(resolveReportId).mockResolvedValue(1)
    vi.mocked(getProtocolPdf).mockRejectedValue(new Error('DIAES_REPAIR_JOBS_CHANGED'))
    render(
        <QueryClientProvider client={new QueryClient()}>
            <WorkOrdersPage />
        </QueryClientProvider>,
    )
    await user.click(await screen.findByRole('button', {name: 'Предварительный просмотр наряда'}))
    await waitFor(() => expect(getProtocolPdf).toHaveBeenCalled())
    expect(vi.mocked(getProtocolPdf).mock.calls.at(-1)?.[4]).toEqual({
        uid: 8,
        expected: [{...job, diagnosisStateId: null, diagnosisArchiveOrder: null}, linked],
    })
})

test.each(['новый диагноз', 'ошибка обновления'] as const)(
    '%s в истории сохраняет черновик и исходный номер диагноза',
    async (event) => {
        const user = userEvent.setup()
        const date = '2026-12-01T10:00:00Z'
        const run = {date, id: 14}
        const history = vi.spyOn(diagnosisRepository, 'getHistory').mockResolvedValue([run])
        vi.spyOn(diagnosisRepository, 'getById').mockResolvedValue({
            date,
            blocks: [],
            partial: false,
        })
        const job = {code: '1.2', name: 'Проверить зазор', diagnosisStateId: 4}
        const items = [
            {...job, diagnosisArchiveOrder: 1},
            {...job, diagnosisArchiveOrder: 2},
        ]
        const api = vi
            .spyOn(diezApi, 'request')
            .mockImplementation(async (args, parse) =>
                parse(
                    args.method === apiMethods.getDiagnosisRepairJobs
                        ? {...(args.data as object), items}
                        : args.data,
                ),
            )
        const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
        render(
            <QueryClientProvider client={client}>
                <WorkOrdersPage />
            </QueryClientProvider>,
        )
        const edits = await screen.findAllByRole('button', {name: 'Изменить работу 1.2'})
        await user.click(edits[0]!)
        const input = screen.getByRole('textbox')
        await user.clear(input)
        await user.type(input, 'Черновик')
        if (event === 'новый диагноз') history.mockResolvedValue([{date, id: 15}, run])
        else history.mockRejectedValue(new Error('Ошибка обновления'))
        await act(async () => {
            await client.refetchQueries({queryKey: queryKeys.home.diagnosisHistory(8)})
        })
        expect(history).toHaveBeenCalledTimes(2)
        if (event === 'ошибка обновления')
            await screen.findByText('Не удалось получить историю диагнозов')
        expect(screen.getByRole('textbox')).toHaveValue('Черновик')
        await user.click(screen.getByRole('button', {name: 'Сохранить изменения'}))
        await waitFor(() =>
            expect(
                api.mock.calls.find(([a]) => a.method === apiMethods.updateDiagnosisRepairJobs)?.[0]
                    .data,
            ).toEqual({
                uid: 8,
                runId: 14,
                expected: items,
                items: [{...items[0], name: 'Черновик'}, items[1]],
            }),
        )
        await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull())
        expect(diagnosisRepository.getById).toHaveBeenLastCalledWith(
            8,
            expect.objectContaining({id: event === 'новый диагноз' ? 15 : 14}),
        )
    },
)
test('чужой диагноз и список другого цеха не попадают в наряд', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse(
            args.method === apiMethods.getRepairList
                ? {
                      placementId: 7,
                      location: 'Чужой цех',
                      revision: 'v1',
                      items: [],
                      incomplete: false,
                  }
                : {uid: 8, runId: 11, items: []},
        ),
    )
    await expect(orderApi(8, 14).read()).rejects.toThrow(/runId/)
    await expect(getRepairList(8, new AbortController().signal)).rejects.toThrow(/другого места/)
})

test('смена даты открывает выбранный диагноз без предупреждения о пропусках', async () => {
    const user = userEvent.setup()
    const date = '2026-12-01T10:00:00Z'
    vi.spyOn(diagnosisRepository, 'getHistory').mockResolvedValue([
        {date, id: 14},
        {date, id: 13},
    ])
    vi.spyOn(diagnosisRepository, 'getById').mockImplementation(async (_, run) => ({
        date,
        blocks: [],
        partial: run.id === 13,
        information: [
            {
                title: 'Для опоры 2 не удалось вычислить значение параметра',
                params: [],
                comment: null,
            },
        ],
    }))
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse({...(args.data as object), items: []}),
    )
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    render(
        <QueryClientProvider client={client}>
            <WorkOrdersPage />
        </QueryClientProvider>,
    )
    const button = await screen.findByRole('button', {name: 'Просмотреть диагноз за другую дату'})
    await user.click(button)
    await user.click(screen.getByRole('button', {name: button.textContent + ' · 2 из 2'}))
    await user.click(screen.getByRole('button', {name: 'Ок'}))
    await waitFor(() =>
        expect(diagnosisRepository.getById).toHaveBeenCalledWith(
            8,
            expect.objectContaining({id: 13}),
        ),
    )
    expect(
        screen.queryByText(/Каких данных не хватает|Данные диагноза неполные|без результата/),
    ).toBeNull()
    expect(await screen.findByRole('button', {name: 'Сформировать автоматически'})).toBeEnabled()
})
