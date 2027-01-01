import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import type {ReactNode} from 'react'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import type {SpectraEntry} from '@/features/measurement-selection'
import {apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {useSpectrumSpinFrequency} from './useSpectrumSpinFrequency'

const request = vi.spyOn(diezApi, 'request')
const notifyError = vi.spyOn(toast, 'error')
const user = {id: 1, login: 'test', name: 'Оператор'}
const ts = '2026-04-08T10:16:26.123456Z'
const entry: SpectraEntry = {
    key: 'record',
    source: 'archive',
    uid: 1346,
    recordId: 477,
    recordKind: 'vector',
    acsType: 1,
    pointNo: 2,
    sourcePointNo: 2,
    period: {source: 'archive', ts, objectIdKnown: false, objectId: null},
    aggregateName: 'Агрегат',
    direction: 1,
    devType: 22,
    acsMode: 1,
    units: 1,
    scale: null,
    upperFreq: 400,
    lowHigh: null,
    sourceComment: '',
    value: null,
    rotationFrequencyHz: 50,
}
const available = {
    contractVersion: 1,
    source: 'archive',
    uid: 1346,
    unitId: '11Ц02',
    recordId: 477,
    ts,
    pointNo: 2,
    sourcePointNo: 2,
    status: 'available',
    spinFrequencyHz: 45.8288459777832,
    configurationSource: 'legacy-concrete',
    configurationSemanticSha256: 'AB'.repeat(32),
    basis: 'spectrum-peak',
    viaTransmission: false,
    reason: null,
}
const capability = {methods: {resolveAcousticSpinFrequency: true}}

function mountHook(initialProps = {record: entry, enabled: true}) {
    const client = new QueryClient()
    return renderHook(({record, enabled}) => useSpectrumSpinFrequency(record, enabled), {
        initialProps,
        wrapper: ({children}: {children: ReactNode}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
}

beforeEach(() => {
    request.mockReset()
    notifyError.mockClear()
    useSessionStore.getState().setSession({user, token: 'test'})
})
afterEach(() => useSessionStore.getState().clearSession())

test('ждёт открытия панели и не запрашивает расчёт на сервере без возможности F₀', async () => {
    request.mockImplementationOnce(async (_command, parse) => parse({methods: {}}))
    const {result, rerender} = mountHook({record: entry, enabled: false})

    expect(result.current.status).toBe('idle')
    expect(request).not.toHaveBeenCalled()

    rerender({record: entry, enabled: true})
    await waitFor(() => expect(result.current.status).toBe('unsupported'))
    expect(request).toHaveBeenCalledOnce()
    expect(request.mock.calls[0]?.[0].method).toBe(apiMethods.getCapabilities)
})

test.each([true, false])(
    'после смены опоры игнорирует запоздалый ответ и повторяет расчёт при новом открытии (успех: %s)',
    async (success) => {
        let finish!: (response: unknown) => void
        let fail!: (error: Error) => void
        const previous = new Promise<unknown>((resolve, reject) => {
            finish = resolve
            fail = reject
        })
        request
            .mockImplementationOnce(async (_command, parse) => parse(capability))
            .mockImplementationOnce(async (_command, parse) => parse(await previous))
            .mockImplementation(async (_command, parse) =>
                parse({...available, pointNo: 3, sourcePointNo: 3, spinFrequencyHz: 21}),
            )
        const {result, rerender} = mountHook()
        await waitFor(() => expect(request).toHaveBeenCalledTimes(2))

        const record = {...entry, pointNo: 3, sourcePointNo: 3}
        rerender({record, enabled: true})
        await waitFor(() => expect(result.current.spinFrequencyHz).toBe(21))
        await act(async () => {
            if (success) finish(available)
            else fail(new ApiResponseError('DIAES_RUNTIME_HUB_UNAVAILABLE'))
        })
        expect(result.current.spinFrequencyHz).toBe(21)
        expect(notifyError).not.toHaveBeenCalled()

        rerender({record, enabled: false})
        expect(result.current.spinFrequencyHz).toBeNull()
        rerender({record, enabled: true})
        await waitFor(() => expect(request).toHaveBeenCalledTimes(4))
    },
)

test('при ошибке показывает сообщение API, разрешает повтор и не подставляет метаданные', async () => {
    request
        .mockImplementationOnce(async (_command, parse) => parse(capability))
        .mockRejectedValueOnce(new ApiResponseError('DIAES_RUNTIME_HUB_UNAVAILABLE'))
        .mockImplementationOnce(async (_command, parse) => parse(available))
    const {result} = mountHook()

    await waitFor(() =>
        expect(result.current).toMatchObject({
            status: 'error',
            reason: 'DIAES_RUNTIME_HUB_UNAVAILABLE',
            spinFrequencyHz: null,
        }),
    )
    expect(request).toHaveBeenCalledTimes(2)
    expect(notifyError).toHaveBeenCalledWith('DIAES_RUNTIME_HUB_UNAVAILABLE')
    await act(async () => result.current.retry())
    await waitFor(() => expect(result.current.spinFrequencyHz).toBe(45.8288459777832))
})

test('перечитывает возможность при новой сессии того же пользователя', async () => {
    request
        .mockImplementationOnce(async (_command, parse) => parse(capability))
        .mockImplementationOnce(async (_command, parse) => parse(available))
        .mockImplementationOnce(async (_command, parse) => parse({methods: {}}))
    const {result} = mountHook()

    await waitFor(() => expect(result.current.status).toBe('available'))
    act(() => useSessionStore.getState().setSession({user, token: 'fresh'}))
    expect(result.current.spinFrequencyHz).toBeNull()
    await waitFor(() => expect(result.current.status).toBe('unsupported'))
    expect(request.mock.calls.map(([command]) => command.method)).toEqual([
        'getCapabilities',
        'resolveAcousticSpinFrequency',
        'getCapabilities',
    ])
})

test('сохраняет расчёт той же записи, пока перечитывает его при новом открытии', async () => {
    let finish!: (response: unknown) => void
    const latest = new Promise<unknown>((resolve) => {
        finish = resolve
    })
    request
        .mockImplementationOnce(async (_command, parse) => parse(capability))
        .mockImplementationOnce(async (_command, parse) => parse(available))
        .mockImplementationOnce(async (_command, parse) => parse(await latest))
    const {result, rerender} = mountHook()
    await waitFor(() => expect(result.current.status).toBe('available'))

    rerender({record: entry, enabled: false})
    rerender({record: entry, enabled: true})
    await waitFor(() => expect(request).toHaveBeenCalledTimes(3))
    expect(result.current.spinFrequencyHz).toBe(45.8288459777832)

    await act(async () => finish({...available, spinFrequencyHz: 26.5}))
    await waitFor(() => expect(result.current.spinFrequencyHz).toBe(26.5))
})
