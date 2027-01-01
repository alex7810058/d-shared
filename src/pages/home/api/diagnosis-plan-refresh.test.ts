import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {launchDiagnosis} from './diagnosis-launch-repository'

const launch = {diagnosticRouteId: 7135, date: '2026-12-27T00:00:00+03:00'}
const pending = {
    canRun: false,
    blockers: ['DIAES_RUNTIME_PLAN_NOT_ADMITTED'],
    runtimeAdmissionVerified: true,
    catalogRefreshPending: true,
}

beforeEach(() => {
    vi.useFakeTimers()
})

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

test('после изменения уставки и активности дожидается нового плана и запускает расчёт один раз', async () => {
    const readyAt = Date.now() + 24_000
    const start = vi.fn<() => void>()
    const run = vi.fn<(data: unknown) => void>()
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getDiagnosisLaunchInfo)
            return parse(Date.now() < readyAt ? pending : {canRun: true, blockers: []})
        if (command.method === apiMethods.runDiagnosis) {
            run(command.data)
            return parse({date: launch.date, states: [], summary: {}})
        }
        throw new Error(command.method)
    })
    const result = launchDiagnosis(1422, launch, {onStart: start}).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(23_999)
    expect(start).not.toHaveBeenCalled()
    expect(run).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1001)
    expect(await result).toBeUndefined()
    expect(start).toHaveBeenCalledOnce()
    expect(run).toHaveBeenCalledOnce()
    expect(run).toHaveBeenCalledWith(expect.objectContaining({uid: 1422, ...launch}))
})

test('при отмене ожидания не запускает расчёт и прекращает проверку готовности', async () => {
    const controller = new AbortController()
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse(pending))
    const result = launchDiagnosis(1422, launch, {signal: controller.signal}).catch(
        (error: unknown) => error,
    )
    await vi.advanceTimersByTimeAsync(0)
    controller.abort()
    await vi.advanceTimersByTimeAsync(1000)
    expect(await result).toMatchObject({name: 'AbortError'})
    expect(request).toHaveBeenCalledOnce()
})

test('не запускает расчёт, если сервер так и не подтвердил готовность нового плана', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse(pending))
    const result = launchDiagnosis(1422, launch).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(61_000)
    const calls = request.mock.calls.length
    await vi.advanceTimersByTimeAsync(60_000)
    expect(request.mock.calls.length).toBeGreaterThan(calls)
    expect(await result).toMatchObject({message: expect.stringMatching(/обновление плана/)})
    expect(
        request.mock.calls.every(([cmd]) => cmd.method === apiMethods.getDiagnosisLaunchInfo),
    ).toBe(true)
})

test('отказ в допуске без признака обновления показывает сразу', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse({...pending, catalogRefreshPending: false}))
    await expect(launchDiagnosis(1422, launch)).rejects.toThrow(/не подготовил/)
    expect(request).toHaveBeenCalledOnce()
})

test('устаревший план не позволяет начать установку параметров вибрации', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            canRun: false,
            blockers: ['DIAES_DIAGNOSTIC_UNIT_STALE'],
            runtimeAdmissionVerified: true,
        }),
    )
    await expect(launchDiagnosis(1422, launch, {installVibration: true})).rejects.toThrow(
        /не применил изменения настроек агрегата/,
    )
    expect(request).toHaveBeenCalledOnce()
})
