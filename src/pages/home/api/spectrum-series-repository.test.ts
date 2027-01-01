import {createHash} from 'node:crypto'

import {expect, test, vi} from 'vitest'

import {apiIfaces} from '@/shared/api/api-ifaces'
import {apiMethods} from '@/shared/api/api-methods'

import {readSpectrumSeries} from './spectrum-series-repository'

const request = vi.hoisted(() =>
    vi.fn<(command: unknown, parse: (data: unknown) => unknown) => Promise<unknown>>(),
)
vi.mock('@/shared/api', async () => ({
    ...(await import('@/shared/api/api-ifaces')),
    ...(await import('@/shared/api/api-methods')),
    diezApi: {request},
}))

test('читает спектр по частям и декодирует отсчёты Float32 в архивном порядке', async () => {
    const entry = {uid: 8, source: 'archive', recordId: 42, acsType: 1, acsMode: 2} as const
    const first = Buffer.alloc(8192 * 4)
    first.writeFloatLE(0.25, 0)
    first.writeFloatLE(1.25, first.length - 4)
    const axis = {available: true, unit: 'Hz', origin: 0, step: 0.625}
    const series = {
        contractVersion: 1,
        uid: 8,
        source: 'archive',
        recordKind: 'vector',
        recordId: 42,
        acsType: 1,
        acsMode: 2,
        encoding: 'float32le-base64',
        totalSampleCount: 8194,
        axis,
    }
    request.mockImplementationOnce(async (_, parse) =>
        parse({
            ...series,
            offset: 0,
            count: 8192,
            hasMore: true,
            payloadBase64: first.toString('base64'),
        }),
    )
    request.mockImplementationOnce(async (_, parse) =>
        parse({
            ...series,
            offset: 8192,
            count: 2,
            hasMore: false,
            payloadBase64: 'AACgPwAAIEA=',
        }),
    )

    const result = await readSpectrumSeries(entry, new AbortController().signal)
    expect(result).toMatchObject({origin: 0, step: 0.625})
    expect(result?.amplitudes).toHaveLength(8194)
    expect(result?.amplitudes[0]).toBe(0.25)
    expect(result?.amplitudes.slice(8191)).toEqual(new Float32Array([1.25, 1.25, 2.5]))
    expect(request).toHaveBeenLastCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticSeries,
            data: {
                uid: 8,
                source: 'archive',
                recordKind: 'vector',
                recordId: 42,
                offset: 8192,
                count: 8192,
            },
        },
        expect.any(Function),
    )
})

test('читает спектр MEAS27 по исходному идентификатору и проверяет SHA-256 отсчётов', async () => {
    const bytes = Buffer.alloc(3200 * 4)
    bytes.writeFloatLE(0.5)
    const payloadSha256 = createHash('sha256').update(bytes).digest('hex')
    const entry = {
        uid: 1407,
        unitId: 'DV8',
        source: 'savedMeasurements',
        recordId: 42,
        acsType: 1,
        acsMode: 2,
        sampleCount: 3200,
        payloadSha256,
    } as const
    const series = {
        contractVersion: 1,
        databaseWritePerformed: false,
        uid: null,
        unitId: 'DV8',
        source: 'savedMeasurements',
        recordKind: 'vector',
        recordId: 42,
        acsType: 1,
        acsMode: 2,
        encoding: 'float32le-base64',
        totalSampleCount: 3200,
        count: 3200,
        offset: 0,
        hasMore: false,
        axis: {available: true, unit: 'Hz', origin: 0, step: 0.3125, source: 'managed-F17'},
        payloadSha256: payloadSha256.toUpperCase(),
        payloadBase64: bytes.toString('base64'),
    }
    request.mockImplementationOnce(async (_, parse) => parse(series))
    request.mockImplementationOnce(async (_, parse) =>
        parse({...series, payloadBase64: Buffer.alloc(bytes.length).toString('base64')}),
    )
    vi.stubGlobal('crypto', undefined)
    try {
        const signal = new AbortController().signal
        const result = await readSpectrumSeries(entry, signal)
        expect(result).toMatchObject({origin: 0, step: 0.3125})
        expect(result?.amplitudes).toHaveLength(3200)
        expect(result?.amplitudes[0]).toBe(0.5)
        expect(request).toHaveBeenLastCalledWith(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.getAcousticSeries,
                data: {
                    unitId: 'DV8',
                    source: 'savedMeasurements',
                    recordKind: 'vector',
                    recordId: 42,
                    offset: 0,
                    count: 3200,
                },
            },
            expect.any(Function),
        )
        await expect(readSpectrumSeries(entry, signal)).rejects.toThrow(/контрольная сумма/i)
    } finally {
        vi.unstubAllGlobals()
    }
})

function readSavedSignalWithSecondChunk(patch: Record<string, unknown> = {}) {
    const bytes = Buffer.alloc(8193 * 4)
    bytes.writeFloatLE(-2.5)
    bytes.writeFloatLE(1.25, bytes.length - 4)
    const payloadSha256 = createHash('sha256').update(bytes).digest('hex')
    const entry = {
        uid: 1407,
        unitId: 'DV8',
        source: 'savedMeasurements',
        recordId: 42,
        acsType: 2,
        acsMode: 1,
        sampleCount: 8193,
        payloadSha256,
    } as const
    const series = {
        contractVersion: 1,
        databaseWritePerformed: false,
        ...entry,
        uid: null,
        recordKind: 'vector',
        encoding: 'float32le-base64',
        totalSampleCount: 8193,
        axis: {available: true, unit: 's', origin: 0.001, step: 0.0004},
    }
    request.mockImplementationOnce(async (_, parse) =>
        parse({
            ...series,
            offset: 0,
            count: 8192,
            hasMore: true,
            payloadBase64: bytes.subarray(0, -4).toString('base64'),
        }),
    )
    request.mockImplementationOnce(async (_, parse) =>
        parse({
            ...series,
            offset: 8192,
            count: 1,
            hasMore: false,
            payloadBase64: bytes.subarray(-4).toString('base64'),
            ...patch,
        }),
    )

    return readSpectrumSeries(entry, new AbortController().signal)
}

test('читает сигнал MEAS27 по частям и переводит временную ось в миллисекунды', async () => {
    const result = await readSavedSignalWithSecondChunk()
    expect(result).toMatchObject({origin: 1, step: 0.4, axisUnit: 'ms'})
    expect(result?.amplitudes).toHaveLength(8193)
    expect(result?.amplitudes[0]).toBe(-2.5)
    expect(result?.amplitudes[8192]).toBe(1.25)
    expect(request).toHaveBeenLastCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticSeries,
            data: {
                unitId: 'DV8',
                source: 'savedMeasurements',
                recordKind: 'vector',
                recordId: 42,
                offset: 8192,
                count: 1,
            },
        },
        expect.any(Function),
    )
})

test.each([
    {name: 'пропущенный отсчёт', patch: {offset: 8193}, error: /offset/},
    {name: 'другая длина ряда', patch: {totalSampleCount: 8194}, error: /Части ряда/},
    {name: 'другая ось во второй порции', patch: {axis: {available: false}}, error: /Части ряда/},
    {
        name: 'повреждённый отсчёт того же размера',
        patch: {payloadBase64: 'AAAAAA=='},
        error: /Контрольная сумма/,
    },
])('отклоняет сигнал MEAS27 — $name', async ({patch, error}) => {
    await expect(readSavedSignalWithSecondChunk(patch)).rejects.toThrow(error)
})
