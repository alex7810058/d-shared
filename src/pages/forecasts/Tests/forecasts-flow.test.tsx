import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {addDays, addMonths, formatISO, startOfDay, startOfMonth} from 'date-fns'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {
    placementFixture,
    unitFixture,
} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

const latest = '2026-04-08T10:22:10.000Z'
const older = '2026-04-07T10:22:10.123456+03:00'
const comment = 'Контрольное обследование.\nКомментарий со второй строкой.'
const runs = [
    {uid: 8, id: 71, date: latest, comment},
    {uid: 8, id: 70, date: latest, comment: 'Повторное обследование'},
    {uid: 8, id: 69, date: older},
]
const snapshot = {
    states: [
        {
            routeItemId: 10,
            diagnosisParameterId: 5,
            diagnosisParameterName: 'Виброскорость',
            value: 3.75,
            status: 'Calculated',
            effectiveLimits: {loLimit: 1.2, hiLimit: 4.5},
        },
    ],
    legacyStates: [
        {
            diagnosisStateId: 12,
            diagnosisStateName: 'Повышенная вибрация',
            associations: [
                {
                    locators: [
                        {
                            selectedRouteItemId: 10,
                            diagnosisParameterId: 5,
                            diagnosisParameterName: 'Виброскорость',
                        },
                    ],
                },
            ],
        },
    ],
    legacyDiagnosisArchiveStates: [
        {diagnosisStateId: 12, diagnosisStateBlockName: 'Электродвигатель'},
    ],
}

let router: ReturnType<typeof createMemoryRouter> | undefined

function deferredResponse() {
    let resolve!: (value: unknown) => void
    let reject!: (error: Error) => void
    const promise = new Promise<unknown>((done, fail) => {
        resolve = done
        reject = fail
    })
    return {promise, resolve, reject}
}

afterEach(() => {
    cleanup()
    toast.dismiss()
    router?.dispose()
    queryClient.clear()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

function openForecasts({
    history = (uid: number): unknown => (uid === 8 ? runs : []),
    details = (runId: number): unknown => [
        {id: String(runId), uid: 8, ts: latest, resultPayload: snapshot},
    ],
    start = '/',
    methods = {},
    update,
    prognosis,
}: {
    history?: (uid: number) => unknown
    details?: (runId: number) => unknown
    start?: string
    methods?: Record<string, (data: unknown) => unknown>
    update?: (data: unknown) => unknown
    prognosis?: (data: unknown) => unknown
} = {}) {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        const handle = methods[args.method]
        if (handle) return parse(await handle(args.data))
        if (args.iface === apiIfaces.unitPlacement && args.method === apiMethods.getList)
            return parse([placementFixture])
        if (args.iface === apiIfaces.unit && args.method === apiMethods.getList)
            return parse([
                {...unitFixture, placement_id: 14, id: 8, unitid: 'Н-1', name: 'Насос'},
                {...unitFixture, placement_id: 14, id: 9, unitid: 'В-1', name: 'Вентилятор'},
            ])
        if (args.iface === apiIfaces.diaes && args.method === apiMethods.getDiagnosisHistory) {
            const {uid} = args.data as {uid: number}
            return parse(await history(uid))
        }
        if (args.method === apiMethods.updateDiagnosisArchive && update)
            return parse(await update(args.data))
        if (args.iface === apiIfaces.diaes && args.method === apiMethods.getDiagnosticRoutes) {
            return parse([{uid: 8, id: 7001}])
        }
        if (
            args.iface === apiIfaces.diaes &&
            args.method === apiMethods.prognoseForDate &&
            prognosis
        ) {
            return parse(await prognosis(args.data))
        }
        if (args.iface === apiIfaces.hub && args.method === apiMethods.queryDiagnosticRuns) {
            const {runId} = args.data as {runId: number}
            return parse(await details(runId))
        }
        if (args.method === apiMethods.getList) return parse([])
        throw new Error(`Неожиданный запрос ${args.iface}.${args.method}`)
    })
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    router = createMemoryRouter(routes, {initialEntries: [start]})
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
    return userEvent.setup()
}

test('Смена режима прогноза сохраняет начатое чтение истории', async () => {
    const page = deferredResponse()
    const history = vi.fn<() => Promise<unknown>>(() => page.promise)
    const user = openForecasts({start: '/forecasts?node=unit:8', history})
    await waitFor(() => expect(history).toHaveBeenCalledOnce())
    for (const name of [
        'Прогноз даты по значению параметра',
        'Прогноз даты отказа',
        'Прогноз ДС на дату',
    ]) {
        await user.click(await screen.findByRole('tab', {name}))
        expect(screen.getByRole('tab', {name})).toHaveAttribute('aria-selected', 'true')
    }
    await act(async () => {
        page.resolve(runs)
        await page.promise
    })
    await waitFor(() =>
        expect(queryClient.getQueryData(queryKeys.home.diagnosisHistory(8))).toHaveLength(3),
    )
    expect(history).toHaveBeenCalledOnce()
})

test('Смена режима до ответа о маршруте сохраняет запрос архива', async () => {
    const route = deferredResponse()
    const page = deferredResponse()
    const history = vi.fn<() => Promise<unknown>>(() => page.promise)
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        history,
        methods: {[apiMethods.getDiagnosticRoutes]: () => route.promise},
    })
    await waitFor(() => expect(history).toHaveBeenCalledOnce())
    const mode = await screen.findByRole('tab', {name: 'Прогноз даты отказа'})
    await user.click(mode)
    expect(mode).toHaveAttribute('aria-selected', 'true')
    await act(async () => route.resolve([{uid: 8, id: 7001}]))
    expect(await screen.findByText('Загрузка истории диагнозов')).toBeVisible()
    await act(async () => page.resolve(runs))
    const dates = within(await screen.findByRole('region', {name: 'Даты диагнозов'}))
    expect(await dates.findAllByRole('listitem')).toHaveLength(3)
    expect(history).toHaveBeenCalledOnce()
})

test('Смена режима не включает повторы при ошибке обновления архива', async () => {
    const history = vi
        .fn<() => Promise<unknown>>()
        .mockResolvedValueOnce(runs)
        .mockRejectedValue(new Error('Ошибка обновления'))
    const user = openForecasts({start: '/forecasts?node=unit:8', history})
    const dates = within(await screen.findByRole('region', {name: 'Даты диагнозов'}))
    expect(await dates.findAllByRole('listitem')).toHaveLength(3)
    await user.click(await screen.findByRole('tab', {name: 'Прогноз даты отказа'}))
    await user.click(await screen.findByRole('tab', {name: 'Прогноз ДС на дату'}))
    const calendar = within(await screen.findByRole('region', {name: 'Дата для прогноза'}))
    await user.click(calendar.getByRole('button', {name: 'Следующий месяц'}))
    await user.click(within(calendar.getByRole('gridcell', {name: /^1$/})).getByRole('button'))
    const queryKey = queryKeys.home.diagnosisHistory(8)
    await act(async () => {
        void queryClient.invalidateQueries({queryKey})
    })
    await waitFor(() => expect(queryClient.getQueryState(queryKey)?.status).toBe('error'))
    expect(history).toHaveBeenCalledTimes(2)
})

test('календарь показывает дату ремонта из журнала за пределами стандартного диапазона', async () => {
    const source = {
        uid: 8,
        firstDiagnosisDate: null,
        lastRepairDate: '1900-02-14',
        blocks: [{blockId: 'a', blockName: 'Электродвигатель', repairDate: '1900-02-14'}],
    }
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        methods: {[apiMethods.getBlockRepairDates]: () => source},
    })
    await user.click(
        await screen.findByRole('button', {name: 'Дата проведения последнего ремонта'}),
    )
    const dialog = within(await screen.findByRole('dialog'))
    expect(await dialog.findByRole('gridcell', {selected: true})).toHaveTextContent('14')
})

test('календарь сохраняет последний выбранный день только для текущего блока, отмена сохраняет прежние данные', async () => {
    const source = {
        uid: 8,
        firstDiagnosisDate: '2025-01-05',
        lastRepairDate: '2025-05-04',
        blocks: [
            {blockId: 'a', blockName: 'Электродвигатель', repairDate: '2025-05-03'},
            {blockId: 'b', blockName: 'Насос', repairDate: '2025-05-04'},
        ],
    }
    const save = vi.fn<() => typeof source>(() => source)
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        methods: {
            [apiMethods.getBlockRepairDates]: () => source,
            [apiMethods.setBlockRepairDates]: save,
        },
    })
    const trigger = await screen.findByRole('button', {name: 'Дата проведения последнего ремонта'})
    await user.click(trigger)
    await user.click(await screen.findByRole('button', {name: 'Отмена'}))
    expect(save).not.toHaveBeenCalled()
    await user.click(trigger)
    const dialog = within(await screen.findByRole('dialog'))
    await user.click(await dialog.findByRole('checkbox', {name: 'Задать поблочно'}))
    await user.click(within(dialog.getByRole('gridcell', {name: '12'})).getByRole('button'))
    await user.click(dialog.getByRole('button', {name: 'ОК'}))
    await waitFor(() =>
        expect(save).toHaveBeenCalledWith(
            expect.objectContaining({
                blocks: [
                    {blockId: 'a', expectedRepairDate: '2025-05-03', repairDate: '2025-05-12'},
                    {blockId: 'b', expectedRepairDate: '2025-05-04', repairDate: '2025-05-04'},
                ],
            }),
        ),
    )
})

test('после обмена опор и переименования ДП прогноз использует ту же физическую опору', async () => {
    const parameter = {
        rowKind: 'Physical',
        name: 'Виброскорость',
        pointNo: 1,
        targetNo: 0,
        blockName: 'Насос',
        value: 8,
        procScheme: 2,
        unit: 'мм/с',
        hiLimit: 4.5,
    }
    const response = {status: 'Unavailable', date: null, comment: 'Нет данных'}
    const calculate = vi.fn<() => typeof response>(() => response)
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        methods: {
            [apiMethods.getDiagnosisHistory]: () => [
                {
                    ...runs[0],
                    active: true,
                    diagnosticRouteId: 7001,
                    legacyDParams: [
                        {...parameter, originalPointNo: 2},
                        {...parameter, originalPointNo: null},
                        {
                            ...parameter,
                            pointNo: 2,
                            originalPointNo: 1,
                            name: 'Новое имя',
                            originalName: 'Виброскорость',
                            value: 6,
                        },
                    ],
                },
            ],
            [apiMethods.prognoseForValue]: calculate,
        },
        details: () => [
            {
                id: 71,
                uid: 8,
                ts: latest,
                resultPayload: {
                    legacyStates: [
                        {
                            ...snapshot.legacyStates[0],
                            associations: [
                                {
                                    locators: [
                                        {
                                            parameterProcessorName: 'Виброскорость',
                                            selectedFulcrumNo: 1,
                                            selectedTargetNo: 0,
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            },
        ],
    })
    await user.click(await screen.findByRole('tab', {name: 'Прогноз даты по значению параметра'}))
    const field = await screen.findByRole('textbox', {name: /Новое значение/})
    await user.type(field, '9')
    await user.click(screen.getByRole('button', {name: 'Сделать прогноз'}))
    await waitFor(() => expect(calculate).toHaveBeenCalledTimes(1))
    expect(calculate).toHaveBeenCalledWith(
        expect.objectContaining({runId: 71, pointNo: 2, name: 'Новое имя'}),
    )
})

test('прогноз по значению передаёт конкретную запись и десятичную запятую, новый ввод снимает результат', async () => {
    const row = {...runs[0], active: true, diagnosticRouteId: 7001}
    const response = {
        status: 'Predicted',
        date: '2027-01-26T09:17:48+03:00',
        comment: '',
        model: 'Использовалась линейная экстраполяция',
    }
    const run = vi.fn<() => typeof response>(() => response)
    const parameter = {
        name: 'Виброскорость',
        pointNo: 1,
        targetNo: 0,
        procScheme: 2,
        rowKind: 'Physical',
        value: 5,
        hiLimit: 4.5,
        unit: 'мм/с',
        blockName: 'Насос',
    }
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        methods: {
            [apiMethods.getDiagnosisHistory]: () => [
                {
                    ...row,
                    legacyDParams: [parameter, {...parameter, name: 'R(Fоп)', unit: null}],
                },
            ],
            [apiMethods.prognoseForValue]: run,
        },
        details: () => [
            {
                uid: 8,
                id: 71,
                ts: latest,
                resultPayload: {
                    ...snapshot,
                    legacyStates: [
                        {
                            ...snapshot.legacyStates[0],
                            associations: [
                                {
                                    locators: [
                                        {
                                            diagnosisParameterName: 'Виброскорость',
                                            parameterProcessorName: 'Виброскорость',
                                            selectedFulcrumNo: 1,
                                            selectedTargetNo: 0,
                                        },
                                        {
                                            diagnosisParameterName: 'R(Fоп)',
                                            parameterProcessorName: 'R(Fоп)',
                                            selectedFulcrumNo: 1,
                                            selectedTargetNo: 0,
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            },
        ],
    })
    await user.click(await screen.findByRole('tab', {name: 'Прогноз даты по значению параметра'}))
    const field = await screen.findByRole('textbox', {name: /Новое значение/})
    await user.type(field, '6,39')
    await user.click(screen.getByRole('button', {name: 'Сделать прогноз'}))
    expect(await screen.findByText(/Прогнозируемая дата — 26.01.2027/)).toBeVisible()
    expect(screen.getByText(response.model)).toBeVisible()
    expect(run).toHaveBeenCalledWith(expect.objectContaining({runId: 71, targetValue: 6.39}))
    await user.clear(field)
    await waitFor(() => expect(screen.queryByText(/Прогнозируемая дата/)).not.toBeInTheDocument())
    await user.type(field, '4,5')
    const selector = screen.getByRole('combobox', {name: 'Диагностический параметр'})
    await user.click(selector)
    await user.click(await screen.findByRole('option', {name: 'R(Fоп) 1-1'}))
    expect(field).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Сделать прогноз'})).toBeDisabled()
    expect(field).toHaveValue('')
    await user.click(selector)
    await user.click(await screen.findByRole('option', {name: 'Виброскорость 1-1'}))
    expect(field).toBeEnabled()
    expect(screen.getByRole('button', {name: 'Сделать прогноз'})).toBeEnabled()
    expect(run).toHaveBeenCalledTimes(1)
})

test('без расчётного маршрута блокирует запуск прогноза отказа', async () => {
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        methods: {[apiMethods.getDiagnosticRoutes]: () => []},
    })
    await user.click(await screen.findByRole('tab', {name: 'Прогноз даты отказа'}))
    expect(await screen.findByText('Расчётный маршрут недоступен')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Сделать прогноз'})).toBeDisabled()
})

test('отдельно рассчитывает ближайший отказ и показывает его порог', async () => {
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        methods: {
            [apiMethods.prognoseFailureDate]: () => ({
                status: 'Predicted',
                diagnosisCount: 4,
                historyFrom: '2026-03-01',
                comment: 'Ближайшие даты отказа',
                candidates: [
                    {
                        name: 'Износ опоры',
                        date: '2027-01-26T09:17:48+03:00',
                        limit: 4,
                        sourceKind: 'DS',
                    },
                ],
            }),
        },
    })
    await user.click(await screen.findByRole('tab', {name: 'Прогноз даты отказа'}))
    await user.click(screen.getByRole('button', {name: 'Сделать прогноз'}))
    expect(await screen.findByRole('cell', {name: 'Износ опоры'})).toBeVisible()
    expect(screen.getByRole('cell', {name: '4'})).toBeVisible()
})

test('отправляет будущую дату из календаря и позволяет повторить прогноз после тайм-аута', async () => {
    const first = deferredResponse()
    const prognosis = vi.fn<(data: unknown) => unknown>().mockReturnValueOnce(first.promise)
    const user = openForecasts({start: '/forecasts?node=unit:8', prognosis})
    const calendar = within(await screen.findByRole('region', {name: 'Дата для прогноза'}))
    await user.click(calendar.getByRole('button', {name: 'Следующий месяц'}))
    const nextMonth = startOfMonth(addMonths(addDays(new Date(), 1), 1))
    await user.click(within(calendar.getByRole('gridcell', {name: /^1$/})).getByRole('button'))
    const prognosisDate = formatISO(startOfDay(nextMonth))
    const run = screen.getByRole('button', {name: 'Сделать прогноз'})
    await user.click(run)
    expect(prognosis).toHaveBeenCalledWith({
        uid: 8,
        diagnosticRouteId: 7001,
        prognosisDate,
        progressId: expect.stringMatching(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        ),
    })
    expect(run).toBeDisabled()

    await act(async () => first.reject(new ApiResponseError('DIAES_PROGNOSIS_FAILED: TIMEOUT')))
    expect(await screen.findByText('Расчётный сервис не ответил вовремя')).toBeVisible()
    expect(run).toBeEnabled()

    prognosis.mockReturnValueOnce({
        status: 'Unavailable',
        isSupported: false,
        forecastDate: null,
        comment: 'Недостаточно данных для прогноза',
    })
    await user.click(run)
    const reason = await screen.findByText('Недостаточно данных для прогноза')
    expect(reason.closest('[data-sonner-toast]')).toHaveAttribute('data-type', 'error')
    expect(prognosis).toHaveBeenCalledTimes(2)
})

test('останавливает только текущий прогноз, показывает процент сервера и ждёт подтверждения', async () => {
    const request = deferredResponse()
    const prognosis = vi.fn<(data: unknown) => unknown>(() => request.promise)
    const cancel = vi.fn<(data: unknown) => unknown>((key) => ({
        ...(key as object),
        status: 'Cancelled',
    }))
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        prognosis,
        methods: {
            [apiMethods.getDiagnosisProgress]: (key) => ({
                ...(key as object),
                found: true,
                status: 'Running',
                percent: 42,
                percentScope: 'phase',
                workPhase: 'DP',
            }),
            [apiMethods.cancelDiagnosis]: cancel,
        },
    })
    await user.click(await screen.findByRole('button', {name: 'Сделать прогноз'}))
    const {prognosisDate, progressId} = prognosis.mock.calls[0]![0] as {
        prognosisDate: string
        progressId: string
    }
    expect(await screen.findByText('42%')).toBeVisible()
    expect(screen.getByRole('progressbar', {name: /прогноза/})).toHaveAttribute(
        'aria-valuenow',
        '42',
    )
    await user.click(screen.getByRole('button', {name: 'Остановить прогноз'}))
    expect(cancel).toHaveBeenCalledWith({
        uid: 8,
        diagnosticRouteId: 7001,
        date: prognosisDate,
        progressId,
    })
    expect(screen.queryByText('Прогноз остановлен')).not.toBeInTheDocument()
    await act(async () =>
        request.resolve({
            status: 'Unavailable',
            isSupported: false,
            forecastDate: null,
            result: {dateForecast: {status: 'Cancelled'}},
        }),
    )
    expect(await screen.findByText('Прогноз остановлен')).toBeVisible()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Сделать прогноз'})).toBeEnabled()
    expect(screen.queryByText('Прогноз на выбранную дату недоступен')).not.toBeInTheDocument()
})

test('игнорирует чужой процент, при начавшейся записи не объявляет отмену и обновляет архив после ухода', async () => {
    const request = deferredResponse()
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        prognosis: () => request.promise,
        methods: {
            [apiMethods.getDiagnosisProgress]: (key) => ({
                ...(key as object),
                uid: 9,
                found: true,
                status: 'Running',
                percent: 90,
            }),
            [apiMethods.cancelDiagnosis]: (key) => ({...(key as object), status: 'WriteStarted'}),
        },
    })
    await user.click(await screen.findByRole('button', {name: 'Сделать прогноз'}))
    const progress = await screen.findByRole('progressbar', {name: /прогноза/})
    expect(progress).not.toHaveAttribute('aria-valuenow')
    await user.click(screen.getByRole('button', {name: 'Остановить прогноз'}))
    expect(await screen.findByText('Сохранение прогноза…')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'В-1 - Вентилятор'}))
    expect(await screen.findByRole('heading', {name: 'В-1 - Вентилятор'})).toBeVisible()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    await act(async () =>
        request.resolve({
            uid: 8,
            diagnosticRouteId: 7001,
            status: 'Predicted',
            isSupported: true,
            runId: 73,
            databaseWritePerformed: true,
            forecastDate: formatISO(startOfDay(addDays(new Date(), 1))),
            result: {
                ...snapshot,
                dateForecast: {
                    status: 'Predicted',
                    diagnosisCount: 4,
                    historyFrom: null,
                    forecastParameterCount: 2,
                },
            },
        }),
    )
    expect(await screen.findByText(/Прогноз рассчитан на/)).toBeVisible()
    expect(queryClient.getQueryState(queryKeys.home.diagnosisHistory(8))?.isInvalidated).toBe(true)
    expect(screen.queryByText('Прогноз остановлен')).not.toBeInTheDocument()
})

test('сообщает о результате для исходного агрегата после смены выбора', async () => {
    const request = deferredResponse()
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        prognosis: () => request.promise,
        methods: {
            [apiMethods.getDiagnosisProgress]: (key) => ({
                ...(key as object),
                found: true,
                status: 'Running',
                stage: 'persist.begin',
                percent: 100,
                workPhase: 'DS',
                percentScope: 'phase',
            }),
        },
    })
    await user.click(await screen.findByRole('button', {name: 'Сделать прогноз'}))
    expect(await screen.findByText('Сохранение прогноза…')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Остановить прогноз'})).toBeDisabled()
    expect(screen.queryByText('100%')).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', {name: 'В-1 - Вентилятор'}))
    expect(await screen.findByRole('heading', {name: 'В-1 - Вентилятор'})).toBeVisible()

    await act(async () =>
        request.resolve({
            status: 'Predicted',
            isSupported: true,
            forecastDate: startOfDay(addDays(new Date(), 1)).toISOString(),
            result: {prognosis: {state: 0}},
        }),
    )
    const result = await screen.findByText(/Прогноз рассчитан на/)
    expect(result.closest('[data-sonner-toast]')).toHaveTextContent('Н-1 - Насос')
})

test('Показывает рассчитанное состояние и группы, снимает результат при изменении истории', async () => {
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        history: () => [{...runs[0], diagnosticRouteId: 7001, active: true}],
        update: (data) => data,
        prognosis: (data) => ({
            isSupported: true,
            status: 'Predicted',
            forecastDate: (data as {prognosisDate: string}).prognosisDate,
            result: {
                prognosis: {
                    state: 1,
                    historyCount: '3',
                    defectGroups: [
                        {group: 'Подшипники', forecastState: 2, isSupported: true},
                        {group: 'Прочее', forecastState: 0, isSupported: false},
                    ],
                },
            },
        }),
    })
    await user.click(await screen.findByRole('button', {name: 'Сделать прогноз'}))
    expect(await screen.findByText(/Состояние по маршруту.*небольшие дефекты/)).toBeVisible()
    expect(screen.getByText(/Подшипники.*предаварийное состояние/)).toBeVisible()
    expect(screen.queryByText(/Прочее/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', {name: /Участие в прогнозе/}))
    await waitFor(() => expect(screen.queryByText(/Состояние по маршруту/)).not.toBeInTheDocument())
})

test('Отображает прогнозный диагноз и отмечает неполные данные вместо оценки по маршруту', async () => {
    const saved = {
        id: 72,
        uid: 8,
        date: latest,
        isForecast: true,
        active: true,
        diagnosticRouteId: 7001,
    }
    const history = vi
        .fn<() => unknown>()
        .mockReturnValueOnce(runs)
        .mockReturnValue([saved, ...runs])
    queryClient.setQueryData(queryKeys.home.diagnosisRun(8, saved.id), {date: latest})
    queryClient.setQueryData(queryKeys.home.diagnosisRun(8, 71), {date: latest})
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        history,
        prognosis: (data) => ({
            runId: saved.id,
            databaseWritePerformed: true,
            uid: 8,
            diagnosticRouteId: 7001,
            isSupported: true,
            status: 'Predicted',
            forecastDate: (data as {prognosisDate: string}).prognosisDate,
            result: {
                ...snapshot,
                dateForecast: {
                    status: 'Predicted',
                    diagnosisCount: 11,
                    historyFrom: '2026-11-22',
                    forecastParameterCount: 3,
                    archiveNote: 'Часть уставок проверена по архиву.',
                },
                legacyStateCoverage: {
                    stateFullyDefinedCount: 0,
                    statePartiallyDefinedCount: 3,
                    stateNoDefinedLocatorsCount: 40,
                    stateWithoutLocatorsCount: 0,
                    isFullyDefined: false,
                },
            },
        }),
    })
    await user.click(await screen.findByRole('button', {name: 'Сделать прогноз'}))
    expect(await screen.findByText(/Активных диагнозов — 11/)).toBeVisible()
    expect(history).toHaveBeenCalledTimes(2)
    expect(queryClient.getQueryData(queryKeys.home.diagnosisHistory(8))).toContainEqual(
        expect.objectContaining({id: saved.id, isForecast: true}),
    )
    expect(queryClient.getQueryData(queryKeys.home.diagnosisRun(8, saved.id))).toBeUndefined()
    expect(queryClient.getQueryData(queryKeys.home.diagnosisRun(8, 71))).toEqual({date: latest})
    expect(screen.getAllByRole('checkbox', {name: /Участие в прогнозе/})).toHaveLength(runs.length)
    expect(screen.queryByText('№ 72')).not.toBeInTheDocument()
    expect(screen.getByText('Часть уставок проверена по архиву.')).toBeVisible()
    expect(screen.getByText(/с частичными — 3, без данных — 40/)).toBeVisible()
    expect(screen.queryByText(/Состояние по маршруту/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: /Электродвигатель/}))
    expect(await screen.findByText('Повышенная вибрация')).toBeVisible()
})

test('Смена маршрута агрегата скрывает прогноз прежнего маршрута за ту же дату', async () => {
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        prognosis: (data) => ({
            isSupported: true,
            status: 'Predicted',
            forecastDate: (data as {prognosisDate: string}).prognosisDate,
            result: {prognosis: {state: 1}},
        }),
    })
    await user.click(await screen.findByRole('button', {name: 'Сделать прогноз'}))
    expect(await screen.findByText(/Состояние по маршруту/)).toBeVisible()
    act(() => {
        queryClient.setQueryData(queryKeys.home.diagnosisRoute(8, null), 7002)
    })
    await waitFor(() => expect(screen.queryByText(/Состояние по маршруту/)).not.toBeInTheDocument())
})

test('Отбирает для прогноза только диагнозы его маршрута и оставляет старую историю для чтения', async () => {
    openForecasts({
        start: '/forecasts?node=unit:8',
        history: () => [
            {...runs[0], diagnosticRouteId: 7001, active: true},
            {...runs[1], diagnosticRouteId: 7002, active: true},
            runs[2],
        ],
    })
    await waitFor(() => {
        const boxes = screen.getAllByRole('checkbox', {name: /Участие в прогнозе/})
        expect(boxes).toHaveLength(2)
        expect(boxes[0]).toBeEnabled()
        expect(boxes[1]).toBeDisabled()
    })
    expect(screen.queryByText('Повторное обследование')).not.toBeInTheDocument()
})

test('Меняет участие одного из двух диагнозов за одно время и перечитывает архив', async () => {
    let active = true
    const update = vi.fn<(data: unknown) => unknown>((data) => {
        const point = data as {active: boolean}
        active = point.active
        return point
    })
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        history: () =>
            runs.map((row) => ({
                ...row,
                diagnosticRouteId: 7001,
                active: row.id === 70 ? active : true,
            })),
        update,
    })
    const boxes = await screen.findAllByRole('checkbox', {name: /Участие в прогнозе/})
    expect(screen.getByText('№ 70')).toBeVisible()
    expect(screen.getByText('№ 71')).toBeVisible()
    expect(boxes[1]).toBeChecked()
    await user.click(boxes[1]!)
    await waitFor(() => expect(boxes[1]).not.toBeChecked())
    expect(update).toHaveBeenCalledWith({
        uid: 8,
        diagnosticRouteId: 7001,
        runId: 70,
        action: 'activity',
        active: false,
    })
    expect(boxes[0]).toBeChecked()
    await waitFor(() => expect(boxes[1]).toBeEnabled())
    await user.click(boxes[1]!)
    await waitFor(() => expect(boxes[1]).toBeChecked())
})

test('прокручивает даты в направлении бокового колеса', async () => {
    openForecasts({start: '/forecasts?node=unit:8'})
    const date = await screen.findByRole('button', {name: /Контрольное обследование/})
    const viewport = date.closest<HTMLElement>('[data-slot="scroll-area-viewport"]')!

    expect(fireEvent.wheel(date, {deltaX: 48, deltaY: 16, cancelable: true})).toBe(false)
    expect(viewport.scrollLeft).toBe(48)
    fireEvent.wheel(date, {deltaX: -32, cancelable: true})
    expect(viewport.scrollLeft).toBe(16)
})

test('открывает архивный диагноз агрегата из раздела «Прогнозы»', async () => {
    const user = openForecasts()
    await user.click(await screen.findByRole('link', {name: 'Прогнозы'}))
    const tree = within(screen.getByRole('complementary', {name: 'Дерево оборудования'}))
    await user.click(await tree.findByRole('button', {name: 'Раскрыть Цех'}))
    await user.click(await screen.findByRole('button', {name: 'Н-1 - Насос'}))

    const main = within(screen.getByRole('main'))
    expect(await main.findByRole('heading', {name: 'Н-1 - Насос'})).toBeVisible()
    expect(main.getByRole('tab', {name: 'Прогноз'})).toHaveAttribute('aria-selected', 'true')
    const history = within(await main.findByRole('region', {name: 'Даты диагнозов'}))
    const dates = history.getAllByRole('button', {name: /\d{2}\.\d{2}\.\d{4}/})
    expect(dates).toHaveLength(3)
    const newest = history.getByRole('button', {name: /Контрольное обследование/})
    expect(newest).toBe(dates[0])
    expect(newest.querySelector('time')).not.toHaveTextContent('№')
    expect(newest).toHaveTextContent('Контрольное обследование.')
    await user.click(history.getAllByRole('button', {name: 'Показать комментарий'})[0]!)
    expect(
        within(screen.getByRole('dialog', {name: 'Комментарий'})).getByText(
            /Комментарий со второй строкой/,
        ),
    ).toBeVisible()
    await user.keyboard('{Escape}')
    await user.click(newest)

    const dialog = await screen.findByRole('dialog', {name: 'Архивный диагноз'})
    expect(screen.getByRole('main', {hidden: true})).not.toContainElement(dialog)
    const diagnosis = within(dialog)
    const commentPanel = within(diagnosis.getByRole('region', {name: 'Комментарий'}))
    expect(commentPanel.getByText(/Комментарий со второй строкой/)).toBeVisible()
    await user.click(await diagnosis.findByRole('button', {name: /Электродвигатель/}))
    expect(diagnosis.getByRole('button', {name: /Электродвигатель.*1 дефект/})).toBeVisible()
    await user.click(
        diagnosis.getByRole('button', {
            name: 'Показать вероятность и силу дефекта Повышенная вибрация',
        }),
    )
    expect(await screen.findByText('Вероятность', {exact: true})).toBeVisible()
    await user.keyboard('{Escape}')
    await user.click(diagnosis.getByRole('button', {name: 'Повышенная вибрация'}))
    const parameter = diagnosis.getByRole('row', {name: /Виброскорость/})
    expect(within(parameter).getByRole('cell', {name: '1,2'})).toBeVisible()
    expect(within(parameter).getByRole('cell', {name: '4,5'})).toBeVisible()
    expect(within(parameter).getByRole('cell', {name: '3,75'})).toBeVisible()
    await user.click(within(parameter).getByRole('button', {name: 'Виброскорость'}))
    const info = screen.getByRole('dialog', {name: 'Дополнительная информация'})
    expect(within(info).getByText('Виброскорость')).toBeVisible()
    await user.click(within(info).getByRole('button', {name: 'Ок'}))
    await user.click(diagnosis.getByRole('button', {name: 'Закрыть'}))
    expect(dialog).not.toBeInTheDocument()
    expect(newest).toHaveFocus()
})

test('открывает другую запись с тем же временем и показывает доступные данные старого диагноза', async () => {
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        details: (runId) => [
            runId === 71
                ? {id: '71', uid: 8, ts: latest, resultPayload: snapshot}
                : {
                      id: '70',
                      uid: 8,
                      ts: latest,
                      resultPayload: null,
                      legacyDiagnosisArchiveStates: [
                          {
                              diagnosisStateId: 1480,
                              diagnosisStateName: 'Дефект подшипника 4',
                              diagnosisStateBlockName: 'Дымосос',
                          },
                      ],
                      legacyDParams: [
                          {
                              rowKind: 'Physical',
                              name: 'Амплитуда',
                              pointNo: 1,
                              targetNo: 0,
                              blockName: 'Дымосос',
                              value: 0,
                              hiLimit: 2.5,
                          },
                      ],
                  },
        ],
    })
    const history = within(await screen.findByRole('region', {name: 'Даты диагнозов'}))
    await user.click(await history.findByRole('button', {name: /Контрольное обследование/}))
    expect(await screen.findByRole('button', {name: /Электродвигатель/})).toBeVisible()
    await user.keyboard('{Escape}')
    await user.click(history.getByRole('button', {name: /Повторное обследование/}))
    const diagnosis = within(screen.getByRole('dialog', {name: 'Архивный диагноз'}))
    expect(await diagnosis.findByText(/содержит неполные данные/)).toBeVisible()
    expect(diagnosis.getByText('Повторное обследование')).toBeVisible()
    await user.click(diagnosis.getByRole('button', {name: /Дымосос/}))
    expect(diagnosis.getByText('Дефект подшипника 4')).toBeVisible()
    expect(diagnosis.queryByRole('row', {name: /Амплитуда/})).not.toBeInTheDocument()
    expect(diagnosis.queryByRole('button', {name: /Электродвигатель/})).not.toBeInTheDocument()
})

test('показывает сохранённую оценку отказа выбранного архивного диагноза', async () => {
    const dsDate = '2019-08-06T05:09:59.9978087+00:00'
    const dpDate = '2019-08-03T20:32:31.7190926+00:00'
    const dateFormat = new Intl.DateTimeFormat('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    })
    const cases = [
        {
            comment: 'Прогноз по дефекту',
            result: {
                isSupported: true,
                status: 'Predicted',
                sourceKind: 'DS',
                sourceName: 'Дефект подшипника 4',
                failureDate: dsDate,
                failureValue: 4,
                failureStrength: 4,
            },
        },
        {
            comment: 'Прогноз по параметру',
            result: {
                isSupported: true,
                status: 'Predicted',
                sourceKind: 'DP',
                sourceName: 'ДефП 4',
                failureDate: dpDate,
                failureValue: 53.25764083862305,
                failureStrength: 4,
            },
        },
        {
            comment: 'Диагноз с отказом',
            result: {isSupported: true, status: 'AlreadyFailed', failureDate: dsDate},
        },
        {comment: 'Диагноз без оценки'},
        {
            comment: 'Диагноз с недоступной оценкой',
            result: {
                isSupported: false,
                status: 'Predicted',
                sourceKind: 'DS',
                failureDate: dsDate,
            },
        },
    ]
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        history: () => cases.map(({comment}, id) => ({uid: 8, id: id + 70, date: latest, comment})),
        details: (runId) => [
            {
                id: String(runId),
                uid: 8,
                ts: latest,
                resultPayload: {...snapshot, legacyFailurePrognosis: cases[runId - 70]?.result},
            },
        ],
    })
    const history = within(await screen.findByRole('region', {name: 'Даты диагнозов'}))
    async function openEstimate(comment: string) {
        await user.click(await history.findByRole('button', {name: new RegExp(comment)}))
        const dialog = within(screen.getByRole('dialog', {name: 'Архивный диагноз'}))
        return within(await dialog.findByRole('region', {name: /сохранённ.*прогноз/i}))
    }

    const defect = await openEstimate('Прогноз по дефекту')
    expect(defect.getByText('Дефект подшипника 4')).toBeVisible()
    expect(defect.getByText('Порог силы')).toBeVisible()
    expect(defect.getByText('4', {exact: true})).toBeVisible()
    expect(defect.getByText(dateFormat.format(new Date(dsDate)).replace(',', ''))).toHaveAttribute(
        'datetime',
        dsDate,
    )
    await user.keyboard('{Escape}')

    const parameter = await openEstimate('Прогноз по параметру')
    expect(parameter.getByText('ДефП 4')).toBeVisible()
    expect(parameter.getByText('Пороговое значение')).toBeVisible()
    expect(parameter.getByText('53,258')).toBeVisible()
    expect(
        parameter.getByText(dateFormat.format(new Date(dpDate)).replace(',', '')),
    ).toHaveAttribute('datetime', dpDate)
    expect(parameter.queryByText('Дефект подшипника 4')).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    const failed = await openEstimate('Диагноз с отказом')
    expect(failed.getByText('Отказ уже зафиксирован')).toBeVisible()
    expect(failed.queryByText(/\d{2}\.\d{2}\.2019/)).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    const missing = await openEstimate('Диагноз без оценки')
    expect(missing.getByText('Сохранённый прогноз отсутствует')).toBeVisible()
    await user.keyboard('{Escape}')

    const unavailable = await openEstimate('Диагноз с недоступной оценкой')
    expect(unavailable.getByText('Сохранённый прогноз недоступен')).toBeVisible()
    expect(unavailable.queryByText(/\d{2}\.\d{2}\.2019/)).not.toBeInTheDocument()
})

test('показывает доступное название и оставляет неверную дату и отсутствующий порог пустыми', async () => {
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        details: (runId) => [
            {
                id: String(runId),
                uid: 8,
                ts: latest,
                resultPayload: {
                    ...snapshot,
                    legacyFailurePrognosis: {
                        isSupported: true,
                        status: 'Predicted',
                        sourceKind: 'DP',
                        sourceName: 'Амплитуда',
                        failureDate: '2019-02-30T05:09:59+00:00',
                        failureValue: null,
                        failureStrength: 4,
                    },
                },
            },
        ],
    })
    await user.click(await screen.findByRole('button', {name: /Контрольное обследование/}))
    const dialog = within(screen.getByRole('dialog', {name: 'Архивный диагноз'}))
    const estimate = within(await dialog.findByRole('region', {name: /сохранённ.*прогноз/i}))
    expect(estimate.getByText('Амплитуда')).toBeVisible()
    expect(estimate.getByText('Пороговое значение')).toBeVisible()
    expect(estimate.queryByText(/^4$/)).not.toBeInTheDocument()
    expect(estimate.queryByText(/\d{2}\.\d{2}\.2019/)).not.toBeInTheDocument()
})

test('различает загрузку, ошибку и отсутствие диагнозов у другого агрегата', async () => {
    const historyRequest = deferredResponse()
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        history: (uid) => (uid === 8 ? historyRequest.promise : []),
    })
    const history = within(await screen.findByRole('region', {name: 'Даты диагнозов'}))
    expect(await history.findByText('Загрузка истории диагнозов')).toBeVisible()
    await act(async () => historyRequest.reject(new Error('API недоступен')))
    expect(await history.findByRole('alert')).toHaveTextContent('Не удалось загрузить историю')
    expect(history.queryByText('Сохранённые диагнозы не найдены')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', {name: 'В-1 - Вентилятор'}))
    expect(await screen.findByRole('heading', {name: 'В-1 - Вентилятор'})).toBeVisible()
    expect(await screen.findByText('Сохранённые диагнозы не найдены')).toBeVisible()
})

test('запоздалый ответ старого диагноза не заменяет выбранный', async () => {
    const previous = deferredResponse()
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        details: (runId) =>
            runId === 71
                ? previous.promise
                : [{id: '70', uid: 8, ts: latest, resultPayload: snapshot}],
    })
    const history = within(await screen.findByRole('region', {name: 'Даты диагнозов'}))
    await user.click(await history.findByRole('button', {name: /Контрольное обследование/}))
    expect(await screen.findByText('Загрузка архивного диагноза')).toBeVisible()
    await user.keyboard('{Escape}')
    await user.click(history.getByRole('button', {name: /Повторное обследование/}))
    expect(await screen.findByRole('button', {name: /Электродвигатель/})).toBeVisible()

    await act(async () =>
        previous.resolve([
            {
                id: '71',
                uid: 8,
                ts: latest,
                resultPayload: {
                    ...snapshot,
                    legacyDiagnosisArchiveStates: [
                        {diagnosisStateId: 12, diagnosisStateBlockName: 'Старый ответ'},
                    ],
                },
            },
        ]),
    )
    expect(screen.getByRole('button', {name: /Электродвигатель/})).toBeVisible()
    expect(screen.queryByRole('button', {name: /Старый ответ/})).not.toBeInTheDocument()
})

test('не показывает подробности диагноза другого агрегата', async () => {
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        details: (runId) => [{id: String(runId), uid: 9, ts: latest, resultPayload: snapshot}],
    })
    await user.click(await screen.findByRole('button', {name: /Контрольное обследование/}))
    const diagnosis = within(screen.getByRole('dialog', {name: 'Архивный диагноз'}))
    expect(await diagnosis.findByRole('alert')).toHaveTextContent(
        'Не удалось открыть архивный диагноз',
    )
    expect(diagnosis.queryByRole('button', {name: /Электродвигатель/})).not.toBeInTheDocument()
})

test('показывает архивные дефекты без отдельных таблиц параметров', async () => {
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        details: (runId) => [
            {
                id: String(runId),
                uid: 8,
                ts: latest,
                resultPayload: {
                    ...snapshot,
                    states: [
                        ...snapshot.states,
                        {
                            routeItemId: 11,
                            diagnosisParameterName: 'Дополнительный параметр',
                            status: 'Calculated',
                            value: 5.3,
                        },
                    ],
                },
                legacyDiagnosisArchiveStates: [
                    ...snapshot.legacyDiagnosisArchiveStates,
                    {
                        diagnosisStateId: 14,
                        diagnosisStateName: 'Состояние муфты',
                        diagnosisStateBlockName: 'Электродвигатель',
                    },
                ],
                legacyDParams: [
                    {
                        rowKind: 'Physical',
                        name: 'Пиковая амплитуда',
                        blockName: 'Электродвигатель',
                        value: 0.82,
                    },
                ],
            },
        ],
    })
    await user.click(await screen.findByRole('button', {name: /Контрольное обследование/}))
    const diagnosis = within(screen.getByRole('dialog', {name: 'Архивный диагноз'}))
    await user.click(await diagnosis.findByRole('button', {name: /Электродвигатель/}))
    expect(diagnosis.getByText('Состояние муфты')).toBeVisible()
    expect(diagnosis.queryByRole('button', {name: 'Параметры диагноза'})).not.toBeInTheDocument()
    expect(diagnosis.queryByRole('row', {name: /Пиковая амплитуда/})).not.toBeInTheDocument()
})

test('запоздалая история первого агрегата не появляется у второго', async () => {
    const previous = deferredResponse()
    const user = openForecasts({
        start: '/forecasts?node=unit:8',
        history: (uid) => (uid === 8 ? previous.promise : []),
    })
    expect(await screen.findByText('Загрузка истории диагнозов')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'В-1 - Вентилятор'}))
    expect(await screen.findByText('Сохранённые диагнозы не найдены')).toBeVisible()

    await act(async () => previous.resolve(runs))
    expect(screen.getByRole('heading', {name: 'В-1 - Вентилятор'})).toBeVisible()
    expect(screen.getByText('Сохранённые диагнозы не найдены')).toBeVisible()
    expect(screen.queryByRole('button', {name: /Контрольное обследование/})).not.toBeInTheDocument()
})
