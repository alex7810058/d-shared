import {beforeEach, expect, test, vi} from 'vitest'

import type {SpectraEntry} from '@/features/measurement-selection'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {
    getSpectrumSpinFrequencyCapabilities,
    selectSpectrumSpinFrequency,
    resolveSpectrumSpinFrequency,
} from './spectrum-spin-frequency-repository'

const request = vi.spyOn(diezApi, 'request')

const ts = '2026-11-24T14:04:37.123456Z'
const spectrum = {
    key: 'record',
    source: 'archive',
    uid: 1346,
    recordId: 477,
    recordKind: 'vector',
    acsType: 1,
    pointNo: 2,
    sourcePointNo: 5,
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
} as const satisfies SpectraEntry

const available = {
    contractVersion: 1,
    source: 'archive',
    uid: 1346,
    unitId: '11Ц02',
    recordId: 477,
    ts,
    pointNo: 2,
    sourcePointNo: 5,
    status: 'available',
    spinFrequencyHz: 45.8288459777832,
    configurationSource: 'legacy-concrete',
    configurationSemanticSha256: 'AB'.repeat(32),
    basis: 'spectrum-peak',
    viaTransmission: false,
    reason: null,
} as const

beforeEach(() => {
    request.mockReset()
})

test.each([undefined, false, 'true', true])(
    'признаёт возможность расчёта только при логическом true (%s)',
    async (flag) => {
        request.mockImplementationOnce(async (_command, parse) =>
            parse({methods: {resolveAcousticSpinFrequency: flag}}),
        )

        await expect(getSpectrumSpinFrequencyCapabilities(() => true)).resolves.toBe(flag === true)
        expect(request).toHaveBeenCalledWith(
            {iface: apiIfaces.diaes, method: apiMethods.getCapabilities},
            expect.any(Function),
            expect.anything(),
        )
    },
)

test('запрашивает расчёт архивной записи по UID и номеру опоры без лишних полей', async () => {
    request.mockImplementationOnce(async (_command, parse) => parse(available))

    await expect(
        resolveSpectrumSpinFrequency(selectSpectrumSpinFrequency(spectrum)!, () => true),
    ).resolves.toMatchObject({
        spinFrequencyHz: 45.8288459777832,
        configurationSource: 'legacy-concrete',
        configurationSemanticSha256: 'AB'.repeat(32),
        basis: 'spectrum-peak',
        viaTransmission: false,
    })

    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.diaes,
            method: 'resolveAcousticSpinFrequency',
            data: {source: 'archive', uid: 1346, recordKind: 'vector', recordId: 477, pointNo: 2},
        },
        expect.any(Function),
        expect.objectContaining({timeoutMs: expect.any(Number)}),
    )
    expect(request.mock.calls[0]?.[2]?.timeoutMs).toBeGreaterThan(90_000)
})

test('использует исходный unitId сохранённого спектра и принимает недоступность без подтверждённых полей', async () => {
    request.mockImplementationOnce(async (_command, parse) =>
        parse({
            contractVersion: 1,
            uid: null,
            ts: null,
            status: 'unavailable',
            spinFrequencyHz: null,
            basis: null,
            viaTransmission: false,
            reason: 'OWNER_UNCONFIRMED',
        }),
    )
    const saved: SpectraEntry = {
        ...spectrum,
        source: 'savedMeasurements',
        period: {...spectrum.period, source: 'savedMeasurements', unitId: 'STD510', acsTypes: [1]},
    }

    await expect(
        resolveSpectrumSpinFrequency(selectSpectrumSpinFrequency(saved)!, () => true),
    ).resolves.toMatchObject({
        status: 'unavailable',
        spinFrequencyHz: null,
        reason: 'OWNER_UNCONFIRMED',
    })
    expect(request.mock.calls[0]?.[0].data).toEqual({
        source: 'savedMeasurements',
        unitId: 'STD510',
        recordKind: 'vector',
        recordId: 477,
        pointNo: 2,
    })
})

test.each([
    {spinFrequencyHz: 0},
    {spinFrequencyHz: Infinity},
    {configurationSemanticSha256: undefined},
    {configurationSemanticSha256: 'ab'.repeat(32)},
    {configurationSemanticSha256: 'AB'.repeat(31)},
    {recordId: 478},
    {source: 'savedMeasurements'},
    {uid: 1347},
    {pointNo: 3},
    {sourcePointNo: 2},
    {ts: '2026-11-24T14:04:37.123999Z'},
])('отклоняет расчёт с некорректным значением или ссылкой %j', async (wrongField) => {
    request.mockImplementationOnce(async (_command, parse) => parse({...available, ...wrongField}))

    await expect(
        resolveSpectrumSpinFrequency(selectSpectrumSpinFrequency(spectrum)!, () => true),
    ).rejects.toThrow('Некорректный ответ API')
})

test.each([
    {pointNo: 0},
    {pointNo: 1.5},
    {recordId: 0},
    {uid: 0},
    {acsType: 2},
    {recordKind: 'scalar'},
] as const)('пропускает запись без допустимого селектора %j', (wrongField) =>
    expect(selectSpectrumSpinFrequency({...spectrum, ...wrongField})).toBeNull(),
)
