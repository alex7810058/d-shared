import {beforeEach, expect, test, vi} from 'vitest'

import {apiIfaces} from '@/shared/api/api-ifaces'
import {apiMethods} from '@/shared/api/api-methods'
import {config} from '@/shared/config'

const request = vi.fn<(...args: unknown[]) => unknown>()
vi.mock('@/shared/api', async () => ({
    ...(await import('@/shared/api/api-ifaces')),
    ...(await import('@/shared/api/api-methods')),
    diezApi: {request: (...args: unknown[]) => request(...args)},
}))

import {UnknownDiagnosisResultError} from './diagnosis-errors'
import {launchDiagnosis, resumeDiagnosis} from './diagnosis-launch-repository'

beforeEach(() => {
    request.mockReset()
})

test.each([
    [
        'ожидании ручного ввода',
        {manualInputs: [{key: 'a'.repeat(64), pointNo: null, targetNo: 1, name: 'Температура'}]},
        'ManualInputsRequired',
    ],
    [
        'ожидании подтверждения',
        {missingProcessors: {revision: 'b'.repeat(64), states: [{name: 'ДС', blockName: 'Блок'}]}},
        'MissingProcessorsError',
    ],
    [
        'отсутствии маршрута',
        {canRun: false, blockers: ['DIAES_DIAGNOSTIC_ROUTE_NOT_FOUND_FOR_UNIT']},
        'DiagnosisError',
    ],
] as const)('при %s установку вибрации ещё не выполняет', async (_, fields, errorName) => {
    request.mockImplementationOnce(async (_, parse) =>
        (parse as (value: unknown) => unknown)({canRun: true, blockers: [], ...fields}),
    )
    const error = await launchDiagnosis(
        8,
        {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'},
        {installVibration: true},
    ).catch((error: Error) => error.constructor.name)
    expect(error).toBe(errorName)
    expect(request).toHaveBeenCalledOnce()
    expect(request.mock.calls[0]?.[0]).toMatchObject({method: apiMethods.getDiagnosisLaunchInfo})
})

test('при обновлении плана ждёт полей ручного ввода до записи конфигурации', async () => {
    const info = vi
        .fn<() => unknown>()
        .mockReturnValueOnce({
            canRun: false,
            blockers: ['DIAES_RUNTIME_PLAN_NOT_ADMITTED'],
            runtimeAdmissionVerified: true,
            catalogRefreshPending: true,
        })
        .mockReturnValueOnce({
            canRun: true,
            blockers: [],
            manualInputs: [{key: 'a'.repeat(64), pointNo: null, targetNo: 1, name: 'Температура'}],
        })
    request.mockImplementation(async (args, parse) => {
        expect(args).toMatchObject({method: apiMethods.getDiagnosisLaunchInfo})
        return (parse as (value: unknown) => unknown)(info())
    })
    await expect(
        launchDiagnosis(
            8,
            {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'},
            {installVibration: true},
        ),
    ).rejects.toMatchObject({fields: [{name: 'Температура'}]})
    expect(request).toHaveBeenCalledTimes(2)
})

test.each(['отмена', 'истечение срока'])(
    'ожидание обновления плана не меняет конфигурацию — %s',
    async (outcome) => {
        vi.useFakeTimers()
        try {
            const controller = new AbortController()
            request.mockImplementation(async (_, parse) =>
                (parse as (value: unknown) => unknown)({
                    canRun: false,
                    blockers: ['DIAES_RUNTIME_PLAN_NOT_ADMITTED'],
                    runtimeAdmissionVerified: true,
                    catalogRefreshPending: true,
                }),
            )
            const result = launchDiagnosis(
                8,
                {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'},
                {
                    installVibration: true,
                    signal: controller.signal,
                },
            ).catch((error: Error) =>
                error.name === 'AbortError' ? error.name : error.constructor.name,
            )
            await vi.advanceTimersByTimeAsync(0)
            if (outcome === 'отмена') controller.abort()
            await vi.advanceTimersByTimeAsync(120_500)
            expect(await result).toBe(outcome === 'отмена' ? 'AbortError' : 'DiagnosisError')
            expect(
                request.mock.calls.every(
                    ([args]) =>
                        (args as {method: string}).method === apiMethods.getDiagnosisLaunchInfo,
                ),
            ).toBe(true)
        } finally {
            vi.useRealTimers()
        }
    },
)

test('если без вибрации ещё нет плана, устанавливает параметры, затем перечитывает план и передаёт профиль', async () => {
    const changed = vi.fn<() => void>()
    const launch = {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01.123456Z'}
    const prognosis = {maxDepth: 14, minPrb: 0}
    const repairJobs = {auto: true, minPrb: 0.9, minStrength: 2}
    request.mockImplementationOnce(async (_, parse) =>
        (parse as (value: unknown) => unknown)({
            canRun: false,
            blockers: ['DIAES_RUNTIME_PLAN_NOT_ADMITTED'],
            runtimeAdmissionVerified: true,
        }),
    )
    request.mockImplementation(async (...params) => {
        const {method} = params[0] as {method: string}
        const parse = params[1] as (data: unknown) => unknown
        if (method === apiMethods.prepareDiagnosisVibration) return parse({changed: true})
        if (method === apiMethods.getDiagnosisLaunchInfo) {
            return parse({canRun: true, blockers: []})
        }
        if (method === apiMethods.runDiagnosis)
            return parse({date: launch.date, states: [], summary: {}})
        if (method === apiMethods.getDiagnosisProgress) return undefined
        throw new Error(method)
    })
    await launchDiagnosis(8, launch, {
        prognosis,
        repairJobs,
        installVibration: true,
        onVibrationInstalled: changed,
    })
    expect(changed).toHaveBeenCalledOnce()
    expect(request.mock.calls[1]?.[2]).toMatchObject({timeoutMs: 150_000})
    expect(request.mock.calls[3]?.[2]).toMatchObject({timeoutMs: config.diezApi.diagnosisTimeoutMs})
    expect(changed.mock.invocationCallOrder[0]).toBeLessThan(
        request.mock.invocationCallOrder[2] ?? 0,
    )
    expect(request.mock.calls.slice(0, 4).map(([args]) => args)).toEqual([
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosisLaunchInfo,
            data: {uid: 8, diagnosticRouteId: 7001},
        },
        {
            iface: apiIfaces.diaes,
            method: apiMethods.prepareDiagnosisVibration,
            data: {uid: 8, ...launch},
        },
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosisLaunchInfo,
            data: {uid: 8, diagnosticRouteId: 7001},
        },
        {
            iface: apiIfaces.diaes,
            method: apiMethods.runDiagnosis,
            data: {
                uid: 8,
                ...launch,
                prognosis,
                repairJobs,
                progressId: expect.any(String),
                storeResult: true,
            },
        },
    ])
})

test.each([true, false])(
    'передаёт согласие и установку вибрации в одном запуске, предварительная обработка — %s',
    async (requiresPreprocessing) => {
        const revision = 'a'.repeat(64)
        const launch = {
            diagnosticRouteId: 7001,
            date: '2019-08-03T13:35:01.000000Z',
            confirmedMissingProcessors: revision,
            confirmedPreprocessing: requiresPreprocessing,
            manualValues: [{key: 'c'.repeat(64), value: 0}],
        }
        const prognosis = {maxStrength: 8}
        const invalidate = vi.fn<() => void>()
        request.mockImplementation(async (args, parser) => {
            const {method} = args as {method: string}
            const parse = parser as (value: unknown) => unknown
            if (method === apiMethods.getDiagnosisLaunchInfo)
                return parse({
                    canRun: true,
                    blockers: [],
                    missingProcessors: {
                        revision,
                        states: [{name: 'ДС', blockName: 'Насос'}],
                        requiresPreprocessing,
                    },
                })
            if (method === apiMethods.getDiagnosisProgress) return undefined
            if (method !== apiMethods.runDiagnosis) throw new Error(method)
            return parse({date: launch.date, states: [], summary: {}})
        })
        await launchDiagnosis(8, launch, {
            installVibration: true,
            onVibrationInstalled: invalidate,
            prognosis,
        })
        const runs = request.mock.calls.filter(
            ([arg]) => (arg as {method: string}).method === apiMethods.runDiagnosis,
        )
        expect(runs).toHaveLength(1)
        expect(runs[0]?.[2]).toMatchObject({
            timeoutMs: config.diezApi.diagnosisTimeoutMs + 150_000,
        })
        const data = (runs[0]?.[0] as {data: Record<string, unknown>} | undefined)?.data
        expect(data).toMatchObject({
            installVibration: true,
            confirmedMissingProcessors: revision,
            manualValues: launch.manualValues,
            prognosis,
        })
        expect(data?.preprocessStoredAcoustics).toEqual(
            requiresPreprocessing ? {apply: true, provenScale: 0} : undefined,
        )
        expect(invalidate).toHaveBeenCalledOnce()
    },
)

test('отмена во время подготовки вибрации не запускает расчёт', async () => {
    const controller = new AbortController()
    const invalidate = vi.fn<() => void>()
    request.mockResolvedValueOnce(undefined)
    request.mockImplementationOnce(async () => {
        controller.abort()
        return true
    })
    await expect(
        launchDiagnosis(
            8,
            {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'},
            {installVibration: true, signal: controller.signal, onVibrationInstalled: invalidate},
        ),
    ).rejects.toMatchObject({name: 'AbortError'})
    expect(request).toHaveBeenCalledTimes(2)
    expect(invalidate).toHaveBeenCalledOnce()
})

test('ошибка обновления плана не означает отката установки вибрации', async () => {
    const invalidate = vi.fn<() => void>()
    request.mockResolvedValueOnce(undefined)
    request.mockRejectedValueOnce(new Error('DIAES_VIBRATION_RUNTIME_REFRESH_PENDING'))
    await expect(
        launchDiagnosis(
            8,
            {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'},
            {installVibration: true, onVibrationInstalled: invalidate},
        ),
    ).rejects.toThrow('DIAES_VIBRATION_RUNTIME_REFRESH_PENDING')
    expect(request).toHaveBeenCalledTimes(2)
    expect(invalidate).toHaveBeenCalledOnce()
})

test('восстановленный опрос переживает сбой связи и отсутствие первого снимка', async () => {
    vi.useFakeTimers()
    const key = {
        uid: 8,
        diagnosticRouteId: 7001,
        date: '2019-08-03T13:35:01.000Z',
        progressId: '32c768f2-caf4-4d7e-b1d7-78327fbe059e',
    }
    const onProgress = vi.fn<(value: unknown) => void>()
    request
        .mockRejectedValueOnce(new Error('Тайм-аут запроса'))
        .mockImplementationOnce((_args, parse) =>
            (parse as (data: unknown) => unknown)({...key, found: false, status: 'NotFound'}),
        )
        .mockImplementationOnce((_args, parse) =>
            (parse as (data: unknown) => unknown)({...key, found: true, status: 'Running'}),
        )
        .mockImplementationOnce((_args, parse) =>
            (parse as (data: unknown) => unknown)({...key, found: true, status: 'Succeeded'}),
        )
    try {
        const completion = resumeDiagnosis(key, new AbortController().signal, onProgress)
        await vi.advanceTimersByTimeAsync(4500)
        await expect(completion).resolves.toMatchObject({status: 'Succeeded'})
        expect(onProgress).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({status: 'Running'}),
        )
        expect(request.mock.calls.map(([args]) => args)).toEqual(
            Array.from({length: 4}, () => ({
                iface: apiIfaces.diaes,
                method: apiMethods.getDiagnosisProgress,
                data: key,
            })),
        )
    } finally {
        vi.useRealTimers()
    }
})

test('запрос прогресса использует ключ запуска и выполняется до получения результата', async () => {
    let finish!: (value: unknown) => void
    const run = new Promise((resolve) => {
        finish = resolve
    })
    const seen: Array<{method: string; data: Record<string, unknown>}> = []
    request.mockImplementation(async (...params) => {
        const args = params[0] as {method: string; data: Record<string, unknown>}
        const parse = params[1] as (data: unknown) => unknown
        seen.push(args)
        if (args.method === apiMethods.getDiagnosisLaunchInfo)
            return parse({canRun: true, blockers: []})
        if (args.method === apiMethods.runDiagnosis) return parse(await run)
        if (args.method === apiMethods.getDiagnosisProgress)
            return parse({...args.data, found: false, status: 'NotFound'})
    })
    const temporaryHighLimits = [
        {fulcrumId: 'f2', referenceParameterId: 27, targetNo: 0, highLimit: 9},
    ]
    const launch = launchDiagnosis(
        8,
        {
            diagnosticRouteId: 7001,
            date: '2019-08-03T13:35:01.123456Z',
        },
        {temporaryHighLimits},
    )
    await vi.waitFor(() =>
        expect(seen.some((item) => item.method === apiMethods.getDiagnosisProgress)).toBe(true),
    )
    const runArgs = seen.find((item) => item.method === apiMethods.runDiagnosis)!.data
    const pollArgs = seen.find((item) => item.method === apiMethods.getDiagnosisProgress)!.data
    expect(pollArgs).toEqual({
        uid: 8,
        diagnosticRouteId: 7001,
        date: '2019-08-03T13:35:01.123456Z',
        progressId: expect.any(String),
    })
    expect(runArgs).toMatchObject(pollArgs)
    expect(runArgs.temporaryHighLimits).toEqual(temporaryHighLimits)
    expect(runArgs).not.toHaveProperty('limitOverrides')
    expect(runArgs).not.toHaveProperty('prognosis')
    expect(seen.some((item) => item.method === apiMethods.prepareDiagnosisVibration)).toBe(false)
    finish({date: '2019-08-03T13:35:01Z', states: [], summary: {}})
    await launch
})

test.each([
    ['Succeeded', undefined],
    ['Cancelled', 'DiagnosisCancelledError'],
    ['Failed', 'UnknownDiagnosisResultError'],
    ['Rejected', 'DiagnosisError'],
])('не ждёт тайм-аут потерянного ответа после %s', async (status, expected) => {
    request.mockImplementation(async (...params) => {
        const {method, data} = params[0] as {method: string; data: Record<string, unknown>}
        const parse = params[1] as (data: unknown) => unknown
        if (method === apiMethods.getDiagnosisLaunchInfo) return parse({canRun: true, blockers: []})
        if (method === apiMethods.runDiagnosis) return new Promise(() => {})
        return parse({...data, found: true, status, isTerminal: true})
    })
    const result = await launchDiagnosis(8, {
        diagnosticRouteId: 7001,
        date: '2019-08-03T13:35:01Z',
    }).catch((error: Error) => error.constructor.name)
    expect(result).toBe(expected)
    expect(request).toHaveBeenCalledTimes(3)
})

test.each([
    'NATS ACK lost',
    'DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED; diaes.runDiagnosis: internal DiagnosticsResult must be an object.',
    'DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED; DIAGNOSIS_STORE_ACK_INVALID',
    'DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED; NATS ACK lost',
])('при потере подтверждения восстанавливает результат (%s)', async (message) => {
    request.mockImplementationOnce(async (_, parse) =>
        (parse as (value: unknown) => unknown)({canRun: true, blockers: []}),
    )
    request.mockRejectedValueOnce(Error(message))
    await expect(
        launchDiagnosis(8, {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'}),
    ).rejects.toBeInstanceOf(UnknownDiagnosisResultError)
})

test.each([
    [1, 'подшипник качения'],
    [2, 'подшипник скольжения'],
    [9, 'рабочее колесо'],
    [7, 'муфта'],
    [6, 'зубчатое зацепление'],
    [13, 'ременная передача'],
])('объясняет недоступную цель %s до запуска', async (entry, part) => {
    request.mockImplementationOnce(async (_, parse) =>
        (parse as (value: unknown) => unknown)({
            canRun: false,
            blockers: ['DIAES_RUNTIME_PLAN_NOT_ADMITTED'],
            runtimeAdmission: {
                reason: `MODERN_RUNTIME_TARGET_UNRESOLVED: DP 71, point=2, entry=${entry}, slot=0`,
            },
        }),
    )
    await expect(
        launchDiagnosis(8, {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'}),
    ).rejects.toThrow(`Для расчёта по опоре 2 требуется ${part}. Проверьте конфигурацию агрегата.`)
    expect(request).toHaveBeenCalledTimes(1)
})

test('предконтроль с причиной отказа не запускает диагноз', async () => {
    request.mockImplementation(async (...args) => {
        const {method} = args[0] as {method: string}
        const parse = args[1] as (data: unknown) => unknown
        if (method === apiMethods.getDiagnosisLaunchInfo)
            return parse({canRun: false, blockers: ['DIAES_RUNTIME_HUB_UNAVAILABLE']})
        throw new Error('Диагноз запущен')
    })
    await expect(
        launchDiagnosis(8, {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'}),
    ).rejects.toThrow(/^Расчётный Hub недоступен$/)
    expect(request).toHaveBeenCalledTimes(1)
})

test.each([
    {
        blocker: 'DIAES_RUNTIME_PLAN_NOT_ADMITTED',
        verified: true,
        expected: /только расчёт без сохранения/i,
    },
    {
        blocker: 'DIAES_RUNTIME_ADMISSION_UNVERIFIED',
        verified: false,
        expected: /не удалось подтвердить готовность/i,
    },
])(
    'не отправляет запрос на запись по маршруту №7124 при $blocker',
    async ({blocker, verified, expected}) => {
        const scope = {uid: 1407, diagnosticRouteId: 7124}
        request.mockImplementationOnce(async (_, parse) =>
            (parse as (data: unknown) => unknown)({
                ...scope,
                measureRouteId: 7111,
                runtimeAdmissionVerified: verified,
                ...(verified ? {canCalculateWithoutStore: true} : {}),
                storeResultSupported: false,
                canRun: false,
                blockers: [blocker],
            }),
        )
        await expect(
            launchDiagnosis(scope.uid, {
                diagnosticRouteId: scope.diagnosticRouteId,
                date: '2026-12-10T12:58:07.000000Z',
            }),
        ).rejects.toThrow(expected)
        expect(request).toHaveBeenCalledTimes(1)
        expect(request.mock.calls[0]?.[0]).toMatchObject({
            method: apiMethods.getDiagnosisLaunchInfo,
            data: scope,
        })
    },
)

test('ошибка опроса не прерывает ожидание результата запуска', async () => {
    let finish!: (value: unknown) => void
    const run = new Promise((resolve) => {
        finish = resolve
    })
    const onPollError = vi.fn<(error: unknown) => void>()
    let progressRequests = 0
    request.mockImplementation(async (...params) => {
        const {method} = params[0] as {method: string}
        const parse = params[1] as (data: unknown) => unknown
        if (method === apiMethods.getDiagnosisLaunchInfo) return parse({canRun: true, blockers: []})
        if (method === apiMethods.runDiagnosis) return parse(await run)
        if (method === apiMethods.getDiagnosisProgress) {
            if (++progressRequests === 1) throw new Error('timeout')
            throw new Error('Ошибка связи')
        }
    })
    const launch = launchDiagnosis(
        8,
        {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'},
        {onPollError},
    )
    await vi.waitFor(() => expect(progressRequests).toBe(2), {timeout: 3000})
    expect(onPollError).toHaveBeenCalledExactlyOnceWith(new Error('Ошибка связи'))
    finish({date: '2019-08-03T13:35:01Z', states: [], summary: {}})
    await expect(launch).resolves.toBeUndefined()
    const calls = request.mock.calls.length
    await new Promise((resolve) => setTimeout(resolve, 1600))
    expect(request).toHaveBeenCalledTimes(calls)
})

test.each([
    ['MODERN_RUNTIME_BEARING_CATALOG_STALE', /справочник подшипников/i],
    [
        'DIAES_DIAGNOSIS_NOT_READY: DIAES_RUNTIME_PLAN_NOT_ADMITTED; MODERN_RUNTIME_TARGET_UNRESOLVED: DS 71, point=1, entry=1, slot=0',
        /по опоре 1 требуется подшипник качения/i,
    ],
    [
        'MODERN_RUNTIME_TARGET_UNRESOLVED: DS 71, point=1, entry=101, slot=0',
        /не удалось найти объект/i,
    ],
    [
        'DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED; DIAES_DIAGNOSIS_CANCELLED',
        /обработанные измерения сохранены/i,
    ],
    ['MODERN_RUNTIME_WORKING_DS_NOT_ASSIGNED', /нет диагностических состояний/i],
    [
        'DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED; DIAES_MISSING_PROCESSOR_CONFIRMATION_REQUIRED',
        /измерения сохранены.+проверьте историю диагнозов/i,
    ],
    [
        'DIAES_DSP_BEFORE_DIAGNOSIS_COMMIT_NOT_CONFIRMED; DO_NOT_RETRY_BLINDLY',
        /не подтвердил сохранение обработанных измерений/i,
    ],
    [
        'DIAES_DSP_BEFORE_DIAGNOSIS_COMMIT_NOT_CONFIRMED; DO_NOT_RETRY_BLINDLY; MODERN_ACOUSTIC_EMPTY_ENABLED_ARCHIVE',
        /не подтвердил сохранение обработанных измерений.+нет данных для диагностирования.+проверьте данные/i,
    ],
    [
        'DIAES_DIAGNOSIS_NOT_READY: DIAES_RUNTIME_ADMISSION_UNVERIFIED; Error: timeout',
        /не удалось подтвердить готовность.+не запущен/i,
    ],
    ['Error: timeout', /результат сохранения неизвестен.+проверьте историю диагнозов/i],
    ['MODERN_UNIT_SOURCE_INCOMPLETE: BEARING_FULCRUM_UNRESOLVED debug', /опор.+подшипник/i],
    ['DIAES_DIAGNOSIS_NOT_READY: DIAES_DIAGNOSTIC_ROUTE_EMPTY', /маршрут пуст/i],
    ['DIAGNOSTIC_MEAS27_OBJECT_SELECTION_REQUIRED', /несколько объектов/i],
    [
        'Hub-native DB acoustic storage resolution failed closed: MODERN_ACOUSTIC_EMPTY_ENABLED_ARCHIVE',
        /нет данных для диагностирования/i,
    ],
    ['Error: internal failure at hub.ts:42', /историю диагнозов/i],
])('объясняет отказ расчёта без кода %s', async (message, expected) => {
    request.mockImplementation(async (...args) => {
        const {method} = args[0] as {method: string}
        const parse = args[1] as (data: unknown) => unknown
        if (method === apiMethods.getDiagnosisLaunchInfo)
            return parse({
                canRun: true,
                blockers: [],
                runtimeAdmissionWarnings: ['DIAES_RUNTIME_PLAN_NOT_ADMITTED'],
            })
        throw Error(message)
    })
    await expect(
        launchDiagnosis(1407, {diagnosticRouteId: 7124, date: '2019-08-03T13:35:01Z'}),
    ).rejects.toThrow(expected)
})
