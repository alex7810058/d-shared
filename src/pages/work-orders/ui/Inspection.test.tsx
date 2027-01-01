import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {diagnosisRepository} from '@/entities/diagnosis'
import {apiIfaces, apiMethods, diezApi, natsClient, queryKeys} from '@/shared/api'

import {WorkOrdersPage} from './WorkOrdersPage'

const placement = {kind: 'placement', id: 'p:2', sourceId: '2', name: 'Цех № 1'}
let selected = placement
const selectUnit = vi.fn<(id: string) => void>()
vi.mock('@/features/equipment-tree', () => ({
    useEquipmentSelection: () => ({
        tab: 'aggregates',
        state: 'ready',
        selected,
        records: [
            {kind: 'unit', sourceId: '7', id: 'unit:7'},
            {kind: 'unit', sourceId: '9', id: 'unit:9'},
        ],
        select: selectUnit,
    }),
}))
vi.mock('@/pages/home', () => ({
    getProtocolPdf: vi.fn<() => void>(),
    resolveReportId: vi.fn<() => void>(),
}))

afterEach(() => {
    selected = placement
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

test('показывает сроки выбранного цеха, выбирает период календарём и печатает показанную версию', async () => {
    const user = userEvent.setup()
    const {revoke, unsubscribe, send} = reportTransport()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        const data = args.data as Record<string, unknown>
        if (args.method === apiMethods.prepareInspectionOrder) {
            send({
                Success: true,
                Data: {
                    revision: 'v1',
                    byteLength: 5,
                    fileName: 'Order.pdf',
                    dataBase64: btoa('%PDF-'),
                },
            })
            return parse({accepted: true, revision: 'v1', topic: data.topic})
        }
        if (args.method === apiMethods.getRepairList)
            return parse({
                ...data,
                revision: 'r0',
                location: 'Цех № 1',
                items: [],
                incomplete: false,
            })
        if (args.method !== apiMethods.getInspectionOrder) throw Error('Неожиданный запрос')
        return parse({
            ...data,
            revision: 'v1',
            missing: 1,
            items: [
                {
                    uid: 7,
                    house: 'Цех № 1',
                    name: 'Насос Н-12',
                    last: null,
                    due: data.from,
                    point: '2',
                    targets: ['Подшипник № 1'],
                },
            ],
        })
    })
    render(
        <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
            <WorkOrdersPage />
        </QueryClientProvider>,
    )
    await user.click(screen.getByRole('tab', {name: 'Обследование'}))
    expect(await screen.findByText('Насос Н-12')).toBeVisible()
    expect(screen.getByText(/Подшипник № 1/)).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.report,
            method: apiMethods.getInspectionOrder,
            data: expect.objectContaining({placementId: 2}),
        }),
        expect.any(Function),
    )
    const picker = screen.getByRole('button', {name: 'Период'})
    await user.click(picker)
    const year = screen.getByRole('combobox', {name: 'Год'})
    expect(year).toHaveTextContent(String(new Date().getFullYear() + 1))
    fireEvent.change(year, {target: {value: '2019'}})
    fireEvent.change(screen.getByRole('combobox', {name: 'Месяц'}), {target: {value: '4'}})
    const day = (date: number) => screen.getByRole('button', {name: new RegExp(date + ' мая')})
    const count = request.mock.calls.length
    await user.click(day(19))
    expect(screen.getByText('Укажите обе даты')).toBeVisible()
    expect(screen.queryByText('Насос Н-12')).toBeNull()
    expect(request).toHaveBeenCalledTimes(count)
    await user.click(day(17))
    expect(await screen.findByText('17.05.2019')).toBeVisible()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        from: '2019-05-17',
        to: '2019-05-19',
    })
    await user.click(day(18))
    await user.click(day(18))
    await user.keyboard('{Escape}')
    expect(picker).toHaveTextContent('18.05.2019 — 18.05.2019')
    expect(await screen.findByText('18.05.2019')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Предварительный просмотр наряда'}))
    expect(await screen.findByTitle('Наряд на обследование, PDF')).toHaveAttribute(
        'src',
        'blob:inspection',
    )
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        revision: 'v1',
        from: '2019-05-18',
        to: '2019-05-18',
        placementId: 2,
    })
    expect(unsubscribe).toHaveBeenCalled()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:inspection'))
    await user.click(screen.getByRole('tab', {name: 'Ремонт'}))
    expect(screen.queryByText('Насос Н-12')).toBeNull()
})

function reportTransport() {
    const revoke = vi.fn<() => void>()
    vi.stubGlobal(
        'URL',
        Object.assign(class extends URL {}, {
            createObjectURL: () => 'blob:inspection',
            revokeObjectURL: revoke,
        }),
    )
    let send: (data: unknown) => void
    const unsubscribe = vi.fn<() => void>()
    vi.spyOn(natsClient, 'getConnection').mockResolvedValue({
        subscribe(_topic: string, {callback}: {callback: (err: null, message: unknown) => void}) {
            send = (data) => callback(null, {json: () => data})
            return {unsubscribe}
        },
        flush: async () => {},
    } as unknown as Awaited<ReturnType<typeof natsClient.getConnection>>)
    return {revoke, unsubscribe, send: (data: unknown) => send(data)}
}

test.each([
    {scenario: 'запись активна', runId: 46, active: true, expected: [46]},
    {scenario: 'запись отключили', runId: 46, active: false, expected: []},
    {
        scenario: 'старый API и две записи за одно время',
        runId: undefined,
        active: true,
        expected: [],
    },
    {
        scenario: 'старый API и одна из двух записей отключена',
        runId: undefined,
        active: false,
        expected: [],
    },
    {
        scenario: 'старый API и одна запись',
        runId: undefined,
        active: true,
        expected: [46],
        unique: true,
    },
])(
    'открывает именно диагноз из списка при изменении архива — $scenario',
    async ({runId, active, expected, unique}) => {
        const user = userEvent.setup()
        const date = '2026-12-01T10:00:00Z'
        const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
        client.setQueryData(queryKeys.home.diagnosisHistory(7), [{id: 44, date, active: true}])
        vi.spyOn(diagnosisRepository, 'getHistory').mockResolvedValue([
            {id: 48, date: '2026-12-03T10:00:00Z', active: false},
            {id: 47, date: unique ? '2026-12-02T10:00:00Z' : date, active: true},
            {id: 46, date, active},
        ])
        const read = vi
            .spyOn(diagnosisRepository, 'getById')
            .mockResolvedValue({date, blocks: [], partial: false})
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
            if (args.method === apiMethods.getDiagnosisRepairJobs)
                return parse({...(args.data as object), items: []})
            return parse({
                placementId: 2,
                location: 'Цех № 1',
                revision: 'r1',
                incomplete: false,
                items: [
                    {
                        uid: 7,
                        runId,
                        date,
                        name: 'Насос',
                        houseId: 2,
                        house: 'Цех № 1',
                        reason: 'Сильный дефект',
                    },
                ],
            })
        })
        const page = () => (
            <QueryClientProvider client={client}>
                <WorkOrdersPage />
            </QueryClientProvider>
        )
        const view = render(page())
        await user.click(await screen.findByRole('button', {name: 'Открыть наряд Насос'}))
        expect(selectUnit).toHaveBeenLastCalledWith('unit:7')
        // Дерево может завершить переход уже после закрытия обработчика кнопки.
        selected = {kind: 'unit', id: 'unit:7', sourceId: '7', name: 'Насос'}
        view.rerender(page())
        const status = expected.length
            ? await screen.findByRole('button', {name: 'Сформировать автоматически'})
            : await screen.findByText(/Выбранный диагноз недоступен/)
        expect(status).toBeVisible()
        expect(read.mock.calls.map(([, run]) => run.id)).toEqual(expected)
        expect(
            request.mock.calls
                .filter(([a]) => a.method === apiMethods.getDiagnosisRepairJobs)
                .map(([a]) => a.data),
        ).toEqual(expected.map((id) => ({uid: 7, runId: id})))
        selected = placement
        view.rerender(page())
        selected = {kind: 'unit', id: 'unit:7', sourceId: '7', name: 'Насос'}
        view.rerender(page())
        // При прямом выборе в дереве открывается уже последний включённый диагноз.
        await waitFor(() =>
            expect(read).toHaveBeenLastCalledWith(7, expect.objectContaining({id: 47})),
        )
    },
)

test('группирует агрегаты, передаёт на печать версию списка и открывает выбранный агрегат', async () => {
    const user = userEvent.setup()
    const {send} = reportTransport()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        const data = args.data as Record<string, unknown>
        if (args.method === apiMethods.prepareRepairList) {
            send({
                Success: true,
                Data: {
                    revision: 'r1',
                    byteLength: 5,
                    fileName: 'RepairList.pdf',
                    dataBase64: btoa('%PDF-'),
                },
            })
            return parse({accepted: true, revision: 'r1', topic: data.topic})
        }
        if (args.method !== apiMethods.getRepairList) throw Error('Неожиданный запрос')
        const item = {
            houseId: 3,
            house: 'Участок А',
            name: 'Насос',
            uid: 7,
            date: '2026-12-01T10:00:00Z',
            reason: 'Превышение вибрации',
        }
        return parse({
            ...data,
            location: 'Цех № 1',
            revision: 'r1',
            incomplete: true,
            items: [
                item,
                {...item, uid: 8, name: 'Вал', reason: 'Сильный дефект'},
                {...item, houseId: 4, house: 'Участок Б', uid: 9, name: 'Привод'},
            ],
        })
    })
    render(
        <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
            <WorkOrdersPage />
        </QueryClientProvider>,
    )
    expect(await screen.findByText('Участок Б')).toBeVisible()
    expect(screen.getAllByText('Участок А')).toHaveLength(1)
    expect(
        screen
            .getAllByRole('row')
            .slice(1)
            .map((row) => row.firstElementChild?.textContent),
    ).toEqual(['Участок А', 'Насос', 'Вал', 'Участок Б', 'Привод'])
    expect(screen.getByText('Нет в дереве')).toBeVisible()
    expect(screen.getByText(/доступны не все данные/)).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Предварительный просмотр наряда'}))
    expect(await screen.findByTitle('Список агрегатов, требующих ремонта, PDF')).toHaveAttribute(
        'src',
        'blob:inspection',
    )
    expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
        iface: apiIfaces.report,
        method: apiMethods.prepareRepairList,
        data: {placementId: 2, revision: 'r1', topic: expect.any(String)},
    })
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', {name: 'Открыть наряд Привод'}))
    expect(selectUnit).toHaveBeenCalledWith('unit:9')
})
