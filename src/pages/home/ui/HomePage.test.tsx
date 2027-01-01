import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useImperativeHandle, type ComponentProps, type PropsWithChildren} from 'react'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import type {diagnosisRepository} from '@/entities/diagnosis'
import {apiIfaces} from '@/shared/api/api-ifaces'
import {apiMethods} from '@/shared/api/api-methods'
import {queryKeys} from '@/shared/api/query-keys'
import {Toaster} from '@/shared/ui/sonner'
import type {SchemeLeave} from '@/widgets/home-diagnoses'

import {HomePage} from './HomePage'

const {request, getById, getLatest, getProtocolFile} = vi.hoisted(() => ({
    getProtocolFile:
        vi.fn<typeof import('@/features/diagnosis-report/api/protocol-api').getProtocolFile>(),
    getLatest: vi.fn<typeof diagnosisRepository.getLatest>(),
    request:
        vi.fn<
            (
                command: {method: string; data: Record<string, unknown>},
                parse: (data: unknown) => unknown,
            ) => Promise<unknown>
        >(),
    getById: vi.fn<typeof diagnosisRepository.getById>(async (_uid, run) => ({
        ...run,
        runId: run.id,
        blocks: [],
        partial: false,
    })),
}))
vi.mock('@/shared/api', async () => ({
    ...(await import('@/shared/api/api-ifaces')),
    ...(await import('@/shared/api/api-methods')),
    ...(await import('@/shared/api/query-keys')),
    getNatsErrorMessage: String,
    diezApi: {request},
}))
vi.mock('@/entities/route', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/entities/route')>()),
    getDiagnosticRoute: () => 7008,
}))
vi.mock('@/entities/diagnosis/api/diagnosis-repository', async (importOriginal) => {
    const actual =
        await importOriginal<typeof import('@/entities/diagnosis/api/diagnosis-repository')>()
    return {
        ...actual,
        diagnosisRepository: {
            ...actual.diagnosisRepository,
            getById,
            getLatest,
        },
    }
})
vi.mock('@/features/equipment-tree', () => ({
    useEquipmentSelection: () => ({
        tab: 'aggregates',
        selected: {kind: 'unit', sourceId: '1346', name: 'Вентилятор'},
    }),
}))
vi.mock('@/widgets/home-diagnoses', async () => ({
    ...(await import('@/widgets/home-diagnoses/ui/DiagnosesTab')),
    DiagnosisComparisonDialog: () => null,
    useDiagnosisComparison: () => ({setOpen: () => {}, pair: []}),
}))
const {scheme, spectra} = vi.hoisted(() => ({
    scheme: vi.fn<typeof import('@/widgets/home-diagnoses').DiagnosisScheme>(),
    spectra: vi.fn<typeof import('./SpectraTab').SpectraTab>(),
}))
vi.mock('@/widgets/home-diagnoses/ui/DiagnosisScheme', () => ({DiagnosisScheme: scheme}))
vi.mock('@/widgets/home-diagnoses/hooks/useDiagnosisScheme', () => ({
    useDiagnosisScheme: () => ({
        query: {isPending: false, isError: false, data: {fulcrums: [{number: 1}]}},
    }),
}))
vi.mock('@/widgets/home-journal', () => ({JournalTab: () => null}))
vi.mock('@/features/diagnosis-report/api/protocol-api', () => ({getProtocolFile}))
vi.mock('./SpectraTab', () => ({SpectraTab: spectra}))
vi.mock('@/widgets/home-trends', () => ({TrendsTab: () => null}))
const latest = '2026-04-08T10:22:10.123456Z'
const older = '2026-04-08T10:16:26.123455Z'

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    toast.dismiss()
})

test('показывает измерения на главной без прежних недоступных команд', async () => {
    setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', {name: 'Измерения'}))
    expect(screen.queryByRole('link', {name: 'Изменить конфигурацию'})).not.toBeInTheDocument()
    for (const name of ['Контур', 'Отмена', 'Удалить', 'Ок']) {
        expect(screen.queryByRole('button', {name})).not.toBeInTheDocument()
    }
    await user.click(screen.getByRole('tab', {name: 'Диагнозы'}))
    expect(screen.getByRole('link', {name: 'Изменить конфигурацию'})).toBeVisible()
})

test('запуск и переход на другую вкладку ждут ответа о сохранении схемы', async () => {
    const leave = vi.fn<NonNullable<SchemeLeave['current']>>()
    function Draft({beforeLeave, children}: PropsWithChildren<{beforeLeave: SchemeLeave}>) {
        useImperativeHandle(beforeLeave, () => leave)
        return children
    }
    const user = setup({SchemeActions: Draft})
    for (const name of ['Диагноз за дату', 'Поставить диагноз']) {
        const button = screen.getByRole('button', {name})
        await waitFor(() => expect(button).toBeEnabled())
        await user.click(button)
        expect(screen.queryByRole('dialog')).toBeNull()
    }
    expect(leave).toHaveBeenCalledTimes(2)
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.runDiagnosis)).toBe(false)
    leave.mockClear()
    await user.click(screen.getByRole('tab', {name: 'Измерения'}))
    expect(leave).toHaveBeenCalled()
    expect(screen.getByRole('tab', {name: 'Диагнозы'})).toHaveAttribute('aria-selected', 'true')
    act(() => leave.mock.lastCall![0].proceed())
    expect(screen.getByRole('tab', {name: 'Измерения'})).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', {name: 'Диагнозы'}))
})

test('по команде схемы открывает просмотр архивных спектров огибающей за время и для объекта диагноза', async () => {
    getById.mockResolvedValueOnce({date: latest, objectId: '5', blocks: [], partial: false})
    const user = setup()
    await waitFor(() => expect(scheme.mock.lastCall?.[0].onSpectra).toBeDefined())
    request.mockImplementationOnce(async ({data}, parse) => {
        expect(data.from).toBe('2026-04-08T10:22:09.123456Z')
        return parse({
            ...data,
            contractVersion: 1,
            hasMore: false,
            periods: [
                {
                    source: 'archive',
                    objectIdKnown: false,
                    objectId: null,
                    ts: latest,
                    acsTypes: [1],
                },
                {source: 'archive', objectIdKnown: true, objectId: '5', ts: latest, acsTypes: [1]},
                {source: 'archive', objectIdKnown: true, objectId: '6', ts: latest, acsTypes: [1]},
            ],
        })
    })
    request.mockImplementationOnce(async ({data}, parse) =>
        parse({
            ...data,
            contractVersion: 1,
            hasMore: false,
            records: [
                {
                    source: 'archive',
                    recordKind: 'vector',
                    recordId: 5,
                    pointNo: 4,
                    sourcePointNo: 4,
                    acsType: 1,
                    acsMode: 2,
                    direction: 1,
                    devType: 7,
                    units: 2,
                    scale: 0,
                    upperFreq: 1000,
                    lowHigh: null,
                    sourceComment: '',
                    value: null,
                },
            ],
        }),
    )
    await act(async () => {
        scheme.mock.lastCall![0].onSpectra!(4, true)
    })
    await waitFor(() =>
        expect(screen.getByRole('tab', {name: 'Измерения'})).toHaveAttribute(
            'aria-selected',
            'true',
        ),
    )
    expect(spectra.mock.lastCall?.[0]).toMatchObject({
        initialView: true,
        entries: [{recordId: 5, uid: 1346, aggregateName: 'Вентилятор', period: {objectId: '5'}}],
    })
    expect(spectra.mock.lastCall?.[0].preferencesState?.[0].preferredSource).toBe('archive')
    await user.click(screen.getByRole('tab', {name: 'Диагнозы'}))
    await user.click(screen.getByRole('tab', {name: 'Измерения'}))
    expect(spectra.mock.lastCall?.[0].initialView).toBe(false)
    await user.click(screen.getByRole('tab', {name: 'Диагнозы'}))
})

test('не переключает вкладку при отсутствии спектров за выбранное время', async () => {
    setup()
    render(<Toaster />)
    await waitFor(() => expect(scheme.mock.lastCall?.[0].onSpectra).toBeDefined())
    request.mockImplementationOnce(async ({data}, parse) =>
        parse({...data, contractVersion: 1, hasMore: false, periods: []}),
    )
    await act(async () => {
        scheme.mock.lastCall![0].onSpectra!(4, false)
    })
    expect(await screen.findByText('Спектры не найдены')).toBeVisible()
    expect(screen.getByRole('tab', {name: 'Диагнозы'})).toHaveAttribute('aria-selected', 'true')
})

function setup({
    SchemeActions = undefined as ComponentProps<typeof HomePage>['SchemeActions'],
    missingProcessor = false,
    manual = false,
    launchError = '',
    protocolHistory = false,
    empty = false,
    routeReadError = false,
    noMeasurements = false,
    measurements = [] as {date: string; runId: number | null}[],
    client = new QueryClient(),
    hasDiagnosticRoutes = () => !empty,
} = {}) {
    request.mockReset()
    getById.mockClear()
    getLatest.mockResolvedValue(
        empty ? null : {date: latest, runId: 46, blocks: [], partial: false},
    )
    request.mockImplementation(async ({method, data}, parse) => {
        if (method === apiMethods.getDiagnosticRoutes) {
            if (routeReadError) throw Error('Не удалось загрузить диагностические маршруты')
            return parse(
                hasDiagnosticRoutes()
                    ? [
                          {uid: 1346, id: 7001},
                          {uid: 1346, id: 7008},
                      ]
                    : [],
            )
        }
        if (method === apiMethods.getDiagnosisAvailableDates) {
            if (noMeasurements)
                return parse({
                    uid: 1346,
                    diagnosticRouteId: 7008,
                    latestCandidateDate: null,
                    dates: [],
                    hasMore: false,
                })
            const date = data.before ? older : latest
            return parse({
                uid: 1346,
                diagnosticRouteId: 7008,
                latestCandidateDate: date,
                dates: [{date}],
                hasMore: !data.before,
            })
        }
        if (method === apiMethods.getVibrationMeasurements) return parse({uid: 1346, measurements})
        if (method === apiMethods.updateDiagnosisArchive && protocolHistory)
            return parse({...data, comment: String(data.comment).trimEnd()})
        if (method === apiMethods.getDiagnosisHistory && protocolHistory)
            return parse([
                {
                    uid: 1346,
                    diagnosticRouteId: 7008,
                    id: 47,
                    date: latest,
                    comment: 'Другой диагноз',
                },
                {
                    uid: 1346,
                    diagnosticRouteId: 7008,
                    id: 46,
                    date: latest,
                    comment: 'Контрольный диагноз',
                },
                {
                    uid: 1346,
                    diagnosticRouteId: 7008,
                    id: 45,
                    date: latest,
                    isForecast: true,
                    comment: 'Оценка на дату',
                },
            ])
        if (method === apiMethods.getDiagnosisHistory) return parse([])
        if (method === apiMethods.getDiagnosisLaunchResult)
            return parse(
                launchError
                    ? {found: false}
                    : {...data, found: true, runId: 49, historyId: 47, state: 1},
            )
        if (method === apiMethods.getDiagnosisLaunchInfo)
            return parse({
                canRun: true,
                blockers: [],
                ...(manual
                    ? {
                          manualInputs: [
                              {
                                  key: 'A'.repeat(64),
                                  pointNo: 1,
                                  targetNo: 0,
                                  name: 'Ток',
                                  ...(data.manualSourceRunId === 47 ? {initialValue: 10.25} : {}),
                              },
                              {
                                  key: 'C'.repeat(64),
                                  pointNo: 2,
                                  targetNo: 0,
                                  name: 'Ток',
                                  ...(data.manualSourceRunId === 47 ? {initialValue: 0} : {}),
                              },
                          ],
                      }
                    : {}),
                ...(missingProcessor
                    ? {
                          missingProcessors: {
                              revision: 'B'.repeat(64),
                              requiresPreprocessing: true,
                              states: [
                                  {
                                      processorSourceId: 29,
                                      name: 'Неисправность насоса',
                                      blockName: 'Блок 1',
                                  },
                              ],
                          },
                      }
                    : {}),
            })
        if (method === apiMethods.getProperties) {
            return parse({
                id: data.id,
                properties: {reportId: 2},
                reportOptions: [{id: 2, name: 'Средние'}],
            })
        }
        if (method === apiMethods.getDiagnosisReportData)
            return parse({
                header: {uid: 1346, diagnosisRunId: data.diagnosisRunId},
                vibration: [{ptNo: 1, vMax: 4.68}],
            })
        if (method === apiMethods.runDiagnosis) {
            if (launchError) throw Error(launchError)
            return parse({date: data.date, states: [], summary: {}})
        }
        if (method === apiMethods.getDiagnosisProgress)
            return parse({...data, found: false, status: 'NotFound'})
        throw new Error(`Неожиданный метод: ${method}`)
    })
    const router = createMemoryRouter([
        {path: '/', element: <HomePage SchemeActions={SchemeActions} />},
    ])
    render(
        <QueryClientProvider client={client}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    )
    return userEvent.setup()
}

test('показывает анимацию сразу, пока ждёт даже списка измерений, и убирает её при ошибке', async () => {
    const user = setup()
    render(<Toaster />)
    const start = screen.getByRole('button', {name: 'Поставить диагноз'})
    await waitFor(() => expect(start).toBeEnabled())
    let reject!: () => void
    request.mockImplementationOnce(
        () =>
            new Promise((_, fail) => {
                reject = () => fail(Error('Сбой'))
            }),
    )
    await user.click(start)
    const preparation = await screen.findByText('Подготовка диагностирования')
    expect(preparation.closest('[data-sonner-toast]')?.querySelector('.animate-spin')).toBeVisible()
    expect(
        request.mock.calls.some(([args]) => args.method === apiMethods.getDiagnosisLaunchInfo),
    ).toBe(false)
    reject()
    expect(await screen.findByText('Не удалось загрузить даты измерений')).toBeVisible()
    await waitFor(() => expect(preparation).not.toBeInTheDocument())
})

test.each([
    ['Cancelled', /Диагностирование отменено/],
    ['WriteStarted', /Запись началась/],
    ['AlreadyCompleted', /Расчёт уже завершён/],
    ['NotFound', /Отмена не подтверждена/],
] as const)(
    'в уведомлении отменяет только активный запуск и учитывает ответ %s',
    async (status, message) => {
        const user = setup()
        render(<Toaster />)
        const start = screen.getByRole('button', {name: 'Поставить диагноз'})
        await waitFor(() => expect(start).toBeEnabled())
        const original = request.getMockImplementation()!
        let finish!: () => void
        let pollCount = 0
        request.mockImplementation(async (args, parse) => {
            const {method, data} = args
            if (method === apiMethods.runDiagnosis) {
                await new Promise<void>((resolve) => {
                    finish = resolve
                })
                if (status === 'Cancelled') throw Error('DIAES_DIAGNOSIS_CANCELLED')
            }
            if (method === apiMethods.getDiagnosisProgress) {
                if (++pollCount === 1) return parse({...data, found: false, status: 'NotFound'})
                return parse({
                    ...data,
                    found: true,
                    status: 'Running',
                    contractVersion: 'dies-diagnostic-runtime-progress.v2',
                    workPhase: 'DP',
                    percentScope: 'phase',
                    percent: 25,
                    dpCompleted: 2,
                    dpTotal: 8,
                })
            }
            if (method === apiMethods.cancelDiagnosis) return parse({...data, status})
            return original(args, parse)
        })
        await user.click(start)
        const cancel = await screen.findByRole('button', {name: 'Отменить'})
        await waitFor(() => expect(screen.getByText(/ДП: 2 из 8/)).toBeVisible())
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25')
        await user.click(cancel)
        const run = request.mock.calls.find(([a]) => a.method === apiMethods.runDiagnosis)?.[0].data
        expect(
            request.mock.calls.find(([a]) => a.method === apiMethods.cancelDiagnosis)?.[0].data,
        ).toEqual({uid: 1346, diagnosticRouteId: 7008, date: latest, progressId: run?.progressId})
        await waitFor(() => expect(screen.getByText(message)).toBeVisible())
        expect(screen.queryAllByRole('button', {name: 'Отменить'})).toHaveLength(
            status === 'NotFound' ? 1 : 0,
        )
        if (status !== 'Cancelled') finish()
        await waitFor(() => expect(start).toBeEnabled())
        const saved = status !== 'Cancelled'
        expect(
            request.mock.calls.some(
                ([args]) => args.method === apiMethods.getDiagnosisLaunchResult,
            ),
        ).toBe(saved)
        await waitFor(() =>
            expect(getById.mock.calls.filter(([, run]) => run.id === 49)).toEqual(
                saved ? [[1346, {id: 49, date: latest}]] : [],
            ),
        )
    },
)

test('при отсутствии подходящих измерений объясняет, почему нельзя рассчитать диагноз', async () => {
    const warning = vi.spyOn(toast, 'warning')
    const user = setup({noMeasurements: true})
    expect(await screen.findByText('Измерения подходящих типов не найдены')).toBeVisible()
    const button = screen.getByRole('button', {name: 'Поставить диагноз'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    await waitFor(() =>
        expect(warning).toHaveBeenCalledWith(
            'Нет подходящих измерений для расчёта диагноза',
            expect.any(Object),
        ),
    )
    expect(request.mock.calls.map(([args]) => args.method)).not.toContain(apiMethods.runDiagnosis)
})

test('без диагнозов показывает времена измерений до микросекунд с прочерками без шкалы', async () => {
    const dates = [latest, latest.replace('456Z', '455Z'), older]
    setup({empty: true, measurements: dates.map((date) => ({date, runId: null}))})
    expect(await screen.findByText('Диагнозы не найдены')).toBeVisible()
    const legend = await screen.findByLabelText('Даты измерений')
    expect(legend.children).toHaveLength(3)
    expect(legend.children[0]).toHaveTextContent('.123456')
    expect(legend.children[1]).toHaveTextContent('.123455')
    expect(screen.getAllByText('—')).toHaveLength(9)
    expect(screen.queryByTestId(/^Столбик/)).toBeNull()
    expect(screen.queryByText(/Загрузка пределов|Нет предела/)).toBeNull()
    expect(getById).not.toHaveBeenCalled()
    expect(request.mock.calls.map(([args]) => args.method)).not.toContain(
        apiMethods.getDiagnosisReportData,
    )
})

test('выбирает шкалу по первому доступному диагнозу и не сдвигает значение на пустую дату', async () => {
    setup({
        empty: true,
        measurements: [
            {date: latest, runId: null},
            {date: older, runId: 37},
        ],
    })
    getById.mockResolvedValueOnce({
        date: older,
        blocks: [],
        partial: false,
        vibrations: [{fulcrumNumber: 1, direction: 'Г', value: 2.34}],
    })
    expect(await screen.findByLabelText('Опора 1, Г, ' + older + ': 2.34')).toBeVisible()
    expect(screen.getByLabelText('Опора 1, Г, ' + latest + ': нет данных')).toHaveTextContent('—')
    expect(screen.getByLabelText('Опора 1, В, ' + older + ': нет данных')).toHaveTextContent('—')
    expect(screen.queryByTestId('Столбик: опора 1, Г, ' + latest)).toBeNull()
    expect(await screen.findByTestId('Столбик: опора 1, Г, ' + older)).toHaveStyle({height: '50%'})
    expect(getById).toHaveBeenCalledTimes(1)
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.getDiagnosisReportData)?.[0].data,
    ).toMatchObject({diagnosisRunId: 37, vibrationScaleOnly: true})
})

test('если свежий результат недоступен, сохраняет его дату и строит шкалу по доступному диагнозу', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setup({
        empty: true,
        measurements: [
            {date: latest, runId: 38},
            {date: older, runId: 37},
        ],
    })
    getById.mockRejectedValueOnce(Error('Нет результата')).mockResolvedValueOnce({
        date: older,
        blocks: [],
        partial: false,
        vibrations: [{fulcrumNumber: 1, direction: 'Г', value: 2.34}],
    })
    expect(
        await screen.findByText('За некоторые даты данные виброскорости недоступны'),
    ).toBeVisible()
    expect(screen.getByLabelText('Опора 1, Г, ' + latest + ': нет данных')).toHaveTextContent('—')
    expect(await screen.findByTestId('Столбик: опора 1, Г, ' + older)).toHaveStyle({height: '50%'})
    expect(
        request.mock.calls
            .filter(([a]) => a.method === apiMethods.getDiagnosisReportData)
            .map(([a]) => a.data.diagnosisRunId),
    ).toEqual([37])
})

test('не показывает число из кэша, если повторное чтение диагноза не удалось', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const client = new QueryClient()
    client.setQueryData(queryKeys.home.diagnosisRun(1346, 37), {
        date: older,
        blocks: [],
        partial: false,
        vibrations: [{fulcrumNumber: 1, direction: 'Г', value: 2.34}],
    })
    getById.mockRejectedValueOnce(Error('Нет результата'))
    setup({client, empty: true, measurements: [{date: older, runId: 37}]})
    expect(
        await screen.findByText('За некоторые даты данные виброскорости недоступны'),
    ).toBeVisible()
    expect(screen.getByLabelText('Опора 1, Г, ' + older + ': нет данных')).toHaveTextContent('—')
    expect(screen.queryByTestId(/^Столбик/)).toBeNull()
})

test('без диагностического маршрута и истории показывает одно сообщение о диагнозах', async () => {
    const warning = vi.spyOn(toast, 'warning')
    const user = setup({empty: true})
    const diagnosis = await screen.findByText('Диагнозы не найдены')
    const layout = diagnosis.closest('.grid')
    expect(screen.queryByText('Диагноз не найден')).not.toBeInTheDocument()
    expect(layout).toHaveClass('grid-cols-1')
    expect(layout).not.toHaveClass('@min-[1202px]:grid-cols-[minmax(0,1fr)_600px]')
    expect(
        screen.queryByText('Для агрегата не настроен диагностический маршрут'),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Диагноз за дату'}))
    await user.click(screen.getByRole('button', {name: 'Поставить диагноз'}))
    expect(warning).toHaveBeenCalledTimes(2)
    expect(warning).toHaveBeenCalledWith('Для агрегата не настроен расчёт диагноза', {
        description: 'Проверьте конфигурацию агрегата и список определяемых состояний.',
    })
    expect(request.mock.calls.map(([args]) => args.method)).not.toContain(apiMethods.runDiagnosis)
})

test('после удаления настроек диагноза не использует прежний маршрут', async () => {
    let configured = true
    const client = new QueryClient()
    const warning = vi.spyOn(toast, 'warning')
    const user = setup({client, hasDiagnosticRoutes: () => configured})
    const button = screen.getByRole('button', {name: 'Поставить диагноз'})
    await waitFor(() => expect(button).toBeEnabled())
    configured = false
    await act(() => client.invalidateQueries({queryKey: queryKeys.home.diagnosisRoute(1346, 7008)}))
    await user.click(screen.getByRole('button', {name: 'Диагноз за дату'}))
    await user.click(button)
    expect(warning).toHaveBeenCalledTimes(2)
    expect(request.mock.calls.map(([args]) => args.method)).not.toContain(apiMethods.runDiagnosis)
})

test('позволяет повторить запрос при ошибке загрузки списка маршрутов', async () => {
    const user = setup({routeReadError: true})
    expect(await screen.findByRole('alert')).toHaveTextContent(
        'Не удалось загрузить диагностические маршруты',
    )
    await user.click(screen.getByRole('button', {name: 'Повторить'}))
    await waitFor(() =>
        expect(
            request.mock.calls.filter(([args]) => args.method === apiMethods.getDiagnosticRoutes),
        ).toHaveLength(2),
    )
})

test.each([
    ['без изменений', undefined, 10.25],
    ['с исправлением', '12,5', 12.5],
    ['с очисткой', '', null],
] as const)(
    'повтор %s берёт значения из подтверждённого диагноза, включая ноль',
    async (_, edit, expected) => {
        const user = setup({manual: true, protocolHistory: true})
        const start = screen.getByRole('button', {name: 'Поставить диагноз'})
        await waitFor(() => expect(start).toBeEnabled())
        await user.click(start)
        await user.click(await screen.findByRole('button', {name: 'Пересчитать'}))
        const first = await screen.findByRole('textbox', {name: 'Ток, точка 1'})
        expect(first).toHaveValue('10,25')
        expect(screen.getByRole('textbox', {name: 'Ток, точка 2'})).toHaveValue('0')
        const scope = {uid: 1346, diagnosticRouteId: 7008}
        const calls = (method: string) =>
            request.mock.calls.filter(([cmd]) => cmd.method === method)
        expect(
            calls(apiMethods.getDiagnosisHistory).some(
                ([cmd]) =>
                    cmd.data.diagnosticRouteId === 7008 &&
                    cmd.data.from === latest &&
                    cmd.data.till === latest &&
                    cmd.data.latestDiagnosisOnly &&
                    cmd.data.limit === 1,
            ),
        ).toBe(true)
        expect(calls(apiMethods.getDiagnosisLaunchInfo)[0]?.[0].data).toEqual({
            ...scope,
            date: latest,
            manualSourceRunId: 47,
        })
        if (edit !== undefined) {
            await user.clear(first)
            if (edit) await user.type(first, edit)
        }
        await user.click(screen.getByRole('button', {name: 'Ок'}))
        await waitFor(() => expect(calls(apiMethods.runDiagnosis)).toHaveLength(1))
        expect(calls(apiMethods.getDiagnosisLaunchInfo).at(-1)?.[0].data).toEqual(scope)
        const run = calls(apiMethods.runDiagnosis)[0]![0].data
        expect(run).not.toHaveProperty('manualSourceRunId')
        expect(run.manualValues).toEqual([
            ...(expected === null ? [] : [{key: 'A'.repeat(64), value: expected}]),
            {key: 'C'.repeat(64), value: 0},
        ])
    },
)

test('запрашивает настроенные параметры до запуска и допускает частичный ввод', async () => {
    const user = setup({manual: true})
    const start = screen.getByRole('button', {name: 'Поставить диагноз'})
    await waitFor(() => expect(start).toBeEnabled())
    await user.click(start)
    const input = await screen.findByRole('textbox', {name: 'Ток, точка 1'})
    await user.type(input, '99')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.runDiagnosis)).toBe(false)
    await user.click(start)
    expect(await screen.findByRole('textbox', {name: 'Ток, точка 1'})).toHaveValue('')
    await user.type(screen.getByRole('textbox', {name: 'Ток, точка 2'}), '12,35')
    await user.click(screen.getByRole('button', {name: 'Ок'}))
    await waitFor(() =>
        expect(
            request.mock.calls.find(([a]) => a.method === apiMethods.runDiagnosis)?.[0].data,
        ).toMatchObject({
            date: latest,
            diagnosticRouteId: 7008,
            manualValues: [{key: 'C'.repeat(64), value: 12.35}],
        }),
    )
})

test('пустая таблица ручного ввода не запрещает запуск после подтверждения пропущенных правил', async () => {
    const user = setup({manual: true, missingProcessor: true})
    const start = screen.getByRole('button', {name: 'Поставить диагноз'})
    await waitFor(() => expect(start).toBeEnabled())
    await user.click(start)
    await user.click(await screen.findByRole('button', {name: 'Продолжить'}))
    await user.click(await screen.findByRole('button', {name: 'Ок'}))
    await waitFor(() =>
        expect(
            request.mock.calls.find(([a]) => a.method === apiMethods.runDiagnosis)?.[0].data,
        ).toMatchObject({confirmedMissingProcessors: 'B'.repeat(64), storeResult: true}),
    )
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.runDiagnosis)?.[0].data,
    ).not.toHaveProperty('manualValues')
})

test('отсутствующее правило требует согласия до запуска и при отмене ничего не считает', async () => {
    const user = setup({missingProcessor: true})
    const start = screen.getByRole('button', {name: 'Поставить диагноз'})
    await waitFor(() => expect(start).toBeEnabled())
    await user.click(start)
    expect(await screen.findByText(/Неисправность насоса/)).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.runDiagnosis)).toBe(false)
    await user.click(start)
    await user.click(await screen.findByRole('button', {name: 'Продолжить'}))
    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                method: apiMethods.runDiagnosis,
                data: expect.objectContaining({
                    confirmedMissingProcessors: 'B'.repeat(64),
                    preprocessStoredAcoustics: {apply: true, provenScale: 0},
                }),
            }),
            expect.any(Function),
            expect.any(Object),
        ),
    )
})

test.each([
    {
        action: 'Поставить диагноз',
        date: latest,
        reason: 'MODERN_ACOUSTIC_EMPTY_ENABLED_ARCHIVE',
        expected: /нет данных для диагностирования/i,
    },
    {
        action: 'Диагноз за дату',
        date: older,
        reason: 'DIAGNOSTIC_MEAS27_OBJECT_SELECTION_REQUIRED',
        expected: /несколько объектов.+выбор объекта пока недоступен/i,
    },
])(
    '«$action» показывает причину отказа и предупреждает о сохранении измерений',
    async ({action, date, reason, expected}) => {
        const error = vi.spyOn(toast, 'error')
        const user = setup({
            missingProcessor: true,
            launchError: `DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED; plan=abc; ids=42; DO_NOT_RETRY_BLINDLY; Error: Ошибка построения диагноза: ${reason}`,
        })
        const start = screen.getByRole('button', {name: action})
        await waitFor(() => expect(start).toBeEnabled())
        await user.click(start)
        if (date === older) {
            await user.click(await screen.findByRole('button', {name: 'Загрузить ещё'}))
            await user.click(await screen.findByRole('button', {name: /\.123455$/}))
            await user.click(screen.getByRole('button', {name: 'Ок'}))
        }
        await user.click(await screen.findByRole('button', {name: 'Продолжить'}))
        await waitFor(() =>
            expect(error).toHaveBeenCalledWith('Не удалось поставить диагноз', expect.any(Object)),
        )
        const description = error.mock.calls.at(-1)?.[1]?.description
        expect(description).toMatch(/измерения сохранены.+проверьте историю диагнозов/i)
        expect(description).toMatch(expected)
        expect(description).not.toContain(reason)
        const attempts = request.mock.calls.filter(
            ([args]) => args.method === apiMethods.runDiagnosis,
        )
        expect(attempts).toHaveLength(1)
        expect(attempts[0]?.[0].data).toMatchObject({
            uid: 1346,
            diagnosticRouteId: 7008,
            date,
            storeResult: true,
            preprocessStoredAcoustics: {apply: true, provenScale: 0},
        })
    },
)

test('после потери подтверждения при обработке открывает сохранённый результат без нового расчёта', async () => {
    const user = setup({
        missingProcessor: true,
        launchError:
            'DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED; diaes.runDiagnosis: internal DiagnosticsResult must be an object.',
    })
    const start = screen.getByRole('button', {name: 'Поставить диагноз'})
    await waitFor(() => expect(start).toBeEnabled())
    const original = request.getMockImplementation()!
    request.mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getDiagnosisLaunchResult)
            return parse({...args.data, found: true, runId: 49, historyId: 47, state: 1})
        return original(args, parse)
    })
    await user.click(start)
    await user.click(await screen.findByRole('button', {name: 'Продолжить'}))
    await waitFor(() => expect(getById).toHaveBeenCalledWith(1346, {id: 49, date: latest}))
    const launches = request.mock.calls.filter(([args]) => args.method === apiMethods.runDiagnosis)
    expect(launches).toHaveLength(1)
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.getDiagnosisLaunchResult)?.[0]
            .data,
    ).toEqual({
        uid: 1346,
        diagnosticRouteId: 7008,
        date: latest,
        progressId: launches[0]?.[0].data.progressId,
    })
})

test('не возвращает прочерк из запроса, начатого до сохранения диагноза', async () => {
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    const queryKey = queryKeys.home.vibrationMeasurements(1346)
    let finish!: () => void
    const initial = client.prefetchQuery({
        queryKey,
        queryFn: () =>
            new Promise((resolve) => {
                finish = () => resolve([{date: latest, runId: null}])
            }),
    })
    const measurements = [{date: latest, runId: 49}]
    const user = setup({client, measurements})
    const button = screen.getByRole('button', {name: 'Поставить диагноз'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    await waitFor(() => expect(getById).toHaveBeenCalledWith(1346, {id: 49, date: latest}))
    await act(async () => {
        finish()
        await initial
    })
    await waitFor(() => expect(client.getQueryData(queryKey)).toEqual(measurements))
})

test('запускает диагноз по последнему времени выбранного маршрута и обновляет панель', async () => {
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    const measurements: {date: string; runId: number | null}[] = [{date: latest, runId: null}]
    const user = setup({client, measurements})
    expect(await screen.findByLabelText('Опора 1, Г, ' + latest + ': нет данных')).toBeVisible()
    measurements[0] = {date: latest, runId: 49}
    const button = screen.getByRole('button', {name: 'Поставить диагноз'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)

    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                method: apiMethods.runDiagnosis,
                data: expect.objectContaining({diagnosticRouteId: 7008, date: latest}),
            }),
            expect.any(Function),
            expect.any(Object),
        ),
    )
    await waitFor(() =>
        expect(client.getQueryData(queryKeys.home.vibrationMeasurements(1346))).toEqual(
            measurements,
        ),
    )
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosisAvailableDates,
            data: {uid: 1346, diagnosticRouteId: 7008, limit: 1},
        },
        expect.any(Function),
    )
})

test('выбирает более раннее измерение на следующей странице и передаёт точное время', async () => {
    const user = setup()
    const shownDate = screen.getByRole('button', {name: 'Просмотреть диагноз за другую дату'})
    const displayDate = (date: string) =>
        new Intl.DateTimeFormat('ru-RU', {dateStyle: 'short', timeStyle: 'medium'})
            .format(new Date(date))
            .replace(',', '')
    await waitFor(() => expect(shownDate).toHaveTextContent(displayDate(latest)))
    expect(shownDate.closest('.grid')).toHaveClass('@min-[1202px]:grid-cols-[minmax(0,1fr)_600px]')
    const button = screen.getByRole('button', {name: 'Диагноз за дату'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    await user.click(await screen.findByRole('button', {name: 'Загрузить ещё'}))
    await user.click(await screen.findByRole('button', {name: /\.123455$/}))
    await user.click(screen.getByRole('button', {name: 'Ок'}))

    await waitFor(() => expect(getById).toHaveBeenCalledWith(1346, {id: 49, date: older}))
    expect(
        screen.getByRole('button', {name: 'Просмотреть диагноз за другую дату'}),
    ).toHaveTextContent(displayDate(older))
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosisAvailableDates,
            data: {uid: 1346, diagnosticRouteId: 7008, limit: 30, before: latest},
        },
        expect.any(Function),
    )
    await user.click(screen.getByRole('tab', {name: 'Измерения'}))
    await user.click(screen.getByRole('tab', {name: 'Диагнозы'}))
    await waitFor(() =>
        expect(
            screen.getByRole('button', {name: 'Просмотреть диагноз за другую дату'}),
        ).toHaveTextContent(displayDate(latest)),
    )
})

test('после расчёта в фоне открывает его результат только при первом возврате в диагнозы', async () => {
    const client = new QueryClient()
    const user = setup({client})
    await user.click(screen.getByRole('tab', {name: 'Измерения'}))
    const completedRun = {id: 49, date: older}
    client.setQueryData(queryKeys.home.diagnosisLaunch(1346), {
        revision: 1,
        progress: null,
        completedRun,
    })
    await user.click(screen.getByRole('tab', {name: 'Диагнозы'}))
    await waitFor(() => expect(getById).toHaveBeenCalledWith(1346, completedRun))
    await user.click(screen.getByRole('tab', {name: 'Измерения'}))
    getById.mockClear()
    await user.click(screen.getByRole('tab', {name: 'Диагнозы'}))
    await waitFor(() => expect(getById).toHaveBeenCalledWith(1346, {id: 46, date: latest}))
    expect(getById).not.toHaveBeenCalledWith(1346, completedRun)
})

test('сохраняет правку при смене ID за одно время, отмена отбрасывает только черновик', async () => {
    const user = setup({protocolHistory: true})
    await user.click(screen.getByRole('tab', {name: 'Протокол'}))
    const select = (id: number) =>
        screen.findByRole('button', {name: new RegExp('08\\.04\\.2026.*№ ' + id)})
    await user.click(await select(46))
    const comment = () => screen.getByRole('textbox', {name: 'Комментарий к диагнозу'})
    await user.clear(comment())
    await user.paste('Ёж № 2 — «Проверка» < & >')
    await user.click(await select(47))
    await waitFor(() => expect(comment()).toHaveValue('Другой диагноз'))
    await user.clear(comment())
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    const changes = request.mock.calls.filter(
        ([cmd]) => cmd.method === apiMethods.updateDiagnosisArchive,
    )
    expect(changes.map(([cmd]) => cmd.data)).toEqual([
        {
            uid: 1346,
            diagnosticRouteId: 7008,
            runId: 46,
            action: 'comment',
            comment: 'Ёж № 2 — «Проверка» < & >',
        },
    ])
})

test('сохранённый прогноз за то же время подписан один раз и доступен только для чтения', async () => {
    const user = setup({protocolHistory: true})
    await user.click(screen.getByRole('tab', {name: 'Протокол'}))
    await user.click(await screen.findByRole('button', {name: /Прогноз · 08\.04\.2026.*№ 45/}))
    expect(screen.getByText(/^Прогноз · 08\.04\.2026.*№ 45$/, {selector: 'p'})).toBeVisible()
    expect(screen.getByText('Оценка на дату')).toBeVisible()
    expect(screen.queryByRole('textbox', {name: 'Комментарий к диагнозу'})).toBeNull()
    expect(screen.queryByRole('button', {name: 'Удалить диагноз'})).toBeNull()
    expect(screen.queryByRole('checkbox', {name: 'Активен'})).toBeNull()
})

test('перед уходом из протокола можно остаться, затем сохранить правку и перейти на другую вкладку', async () => {
    const user = setup({protocolHistory: true})
    await user.click(screen.getByRole('tab', {name: 'Протокол'}))
    const field = await screen.findByRole('textbox', {name: 'Комментарий к диагнозу'})
    await user.type(field, ' плюс')
    const leave = () => user.click(screen.getByRole('tab', {name: 'Диагнозы'}))
    await leave()
    await user.click(screen.getByRole('button', {name: 'Остаться'}))
    expect(field).toHaveValue('Другой диагноз плюс')
    await leave()
    await user.click(screen.getByRole('button', {name: 'Сохранить и перейти'}))
    await waitFor(() =>
        expect(screen.getByRole('tab', {name: 'Диагнозы'})).toHaveAttribute(
            'aria-selected',
            'true',
        ),
    )
    expect(
        request.mock.calls
            .filter(([cmd]) => cmd.method === apiMethods.updateDiagnosisArchive)
            .map(([cmd]) => cmd.data),
    ).toEqual([
        {
            uid: 1346,
            diagnosticRouteId: 7008,
            runId: 47,
            action: 'comment',
            comment: 'Другой диагноз плюс',
        },
    ])
})

test('открывает PDF выбранного диагноза из вкладки протокола', async () => {
    const loading = vi.spyOn(toast, 'loading').mockReturnValue('protocol-progress')
    const dismiss = vi.spyOn(toast, 'dismiss')
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:protocol-test')
    const revokeObjectURL = vi.fn<(url: string) => void>()
    vi.stubGlobal(
        'URL',
        class extends URL {
            static createObjectURL = createObjectURL
            static revokeObjectURL = revokeObjectURL
        },
    )
    getProtocolFile.mockResolvedValue({
        blob: new Blob(['%PDF-1.5'], {type: 'application/pdf'}),
        name: 'DiagReport-46.pdf',
    })
    const user = setup({protocolHistory: true})
    await user.click(screen.getByRole('tab', {name: 'Протокол'}))
    expect(await screen.findByRole('button', {name: /08\.04\.2026.*№ 47/})).toHaveAttribute(
        'aria-pressed',
        'true',
    )
    await user.click(screen.getByRole('button', {name: /08\.04\.2026.*№ 46/}))
    expect(screen.getByRole('textbox', {name: 'Комментарий к диагнозу'})).toHaveValue(
        'Контрольный диагноз',
    )
    await user.click(screen.getByRole('button', {name: 'Сформировать'}))
    expect(loading).toHaveBeenCalledWith('Протокол формируется…')
    await waitFor(() =>
        expect(getProtocolFile).toHaveBeenCalledWith(46, 2, expect.any(AbortSignal)),
    )
    expect(request).toHaveBeenCalledWith(
        {iface: apiIfaces.unit, method: apiMethods.getProperties, data: {id: 1346}},
        expect.any(Function),
    )
    expect(await screen.findByRole('dialog', {name: 'Протокол'})).toBeVisible()
    expect(dismiss).toHaveBeenCalledWith('protocol-progress')
    const save = screen.getByRole('link', {name: 'Сохранить PDF'})
    expect(save).toHaveAttribute('download', 'DiagReport-46.pdf')
    await user.click(screen.getByRole('button', {name: 'Закрыть'}))
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:protocol-test')
})
