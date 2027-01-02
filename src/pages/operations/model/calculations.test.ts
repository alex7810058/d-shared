import {describe, expect, test} from 'vitest'

import {
    makeAssembly,
    makeCapabilities,
    makeEntry,
    makeOperationsPeriod,
    makePeriod,
    makeRecord,
    testSha256,
    testTimestamp,
} from '../Tests/fixtures'
import {dspSelector, toDspSelector, toSeriesSelector} from './calculations'
import {
    DISPLAY_OPTIONS,
    buildGraphRequest,
    isGraphRequestEnabled,
    type GraphRequestInput,
} from './calculations-graph'

function graphInput(overrides: Partial<GraphRequestInput> = {}): GraphRequestInput {
    return {
        uid: 1407,
        unitId: 'DV8',
        entry: makeEntry(),
        assembly: null,
        displayType: 'signal',
        ...overrides,
    }
}

describe('canonical DSP selectors', () => {
    test('сохраняет точный период и исходный SHA vector', () => {
        const period = makeOperationsPeriod()

        expect(dspSelector(makeRecord(), period)).toEqual({
            source: 'archive',
            recordKind: 'vector',
            recordId: 995,
            ts: testTimestamp,
            objectIdKnown: false,
            objectId: null,
            payloadSha256: testSha256,
        })
    })

    test('archive scalar использует null SHA, а vector без SHA отклоняется', () => {
        const period = makeOperationsPeriod()
        const scalar = makeRecord({recordKind: 'scalar', value: 12, payloadSha256: null})

        expect(dspSelector(scalar, period).payloadSha256).toBeNull()
        expect(() => dspSelector(makeRecord({payloadSha256: null}), period)).toThrow(
            'payloadSha256',
        )
        expect(() => toSeriesSelector(makeEntry({payloadSha256: undefined}))).toThrow(
            'payloadSha256',
        )
    })

    test('отклоняет несовпадение source и measurementSamples', () => {
        expect(() =>
            dspSelector(makeRecord({source: 'savedMeasurements'}), makeOperationsPeriod()),
        ).toThrow('Source mismatch')
        expect(() =>
            dspSelector(
                makeRecord({source: 'measurementSamples'}),
                makePeriod({source: 'measurementSamples'}),
            ),
        ).toThrow('measurementSamples')
    })

    test('mass selection использует periods[periodIndex]', () => {
        const periods = [
            makeOperationsPeriod({ts: '2026-12-10T12:58:07.000000Z'}),
            makeOperationsPeriod({ts: '2026-12-10T12:59:07.000000Z'}),
        ]
        const entry = makeEntry({period: periods[0], periodIndex: 1})

        expect(toDspSelector(entry, periods).ts).toBe(periods[1]!.ts)
        expect(() => toDspSelector(makeEntry({periodIndex: 9}), periods)).toThrow(
            'periodIndex',
        )
    })
})

describe('graph request routing', () => {
    test('без сборки signal и готовый спектр читаются через getAcousticSeries', () => {
        expect(buildGraphRequest(graphInput())).toMatchObject({
            kind: 'series',
            method: 'getAcousticSeries',
            params: {uid: 1407, view: 'full'},
        })
        expect(
            buildGraphRequest(
                graphInput({displayType: 'spectrum', entry: makeEntry({acsType: 1})}),
            ),
        ).toMatchObject({kind: 'series', method: 'getAcousticSeries'})
    })

    test('без сборки спектр сигнала маршрутизируется в getDspVisualization', () => {
        expect(buildGraphRequest(graphInput({displayType: 'spectrum'}))).toMatchObject({
            kind: 'visualization',
            method: 'getDspVisualization',
            params: {uid: 1407, unitId: 'DV8', kind: 'spectrum'},
        })
    })

    test('с сборкой всегда используется runDspAssembly с display и revision', () => {
        const request = buildGraphRequest(
            graphInput({assembly: makeAssembly({id: 7, revision: 3}), displayType: 'signal'}),
        )

        expect(request).toMatchObject({
            kind: 'dsp',
            method: 'runDspAssembly',
            params: {
                uid: 1407,
                unitId: 'DV8',
                assemblyId: 7,
                expectedRevision: 3,
                display: {kind: 'signal', options: {}},
            },
        })
    })

    test('отклоняет некорректный uid, несовместимую запись и unsupported assembly', () => {
        expect(() => buildGraphRequest(graphInput({uid: 0}))).toThrow('uid')
        expect(
            buildGraphRequest(
                graphInput({entry: makeEntry({recordKind: 'scalar', value: 1})}),
            ),
        ).toBeNull()
        expect(
            buildGraphRequest(
                graphInput({assembly: makeAssembly({configurationSupported: false})}),
            ),
        ).toBeNull()
    })

    test('capabilities fail-closed и проверяют assembly configurationSupported', () => {
        expect(isGraphRequestEnabled(graphInput(), makeCapabilities())).toBe(true)
        expect(
            isGraphRequestEnabled(graphInput(), makeCapabilities({loaded: false})),
        ).toBe(false)
        expect(
            isGraphRequestEnabled(
                graphInput({assembly: makeAssembly({configurationSupported: false})}),
                makeCapabilities(),
            ),
        ).toBe(false)
        expect(
            isGraphRequestEnabled(
                graphInput({
                    displayType: 'spectrum',
                    entry: makeEntry({acsType: 1}),
                }),
                makeCapabilities({rawSeriesEnabled: false}),
            ),
        ).toBe(false)
    })

    test('отложенные двухвходовые виды остаются disabled', () => {
        expect(DISPLAY_OPTIONS.find(({value}) => value === 'orbit')?.disabled).toBe(true)
        expect(
            DISPLAY_OPTIONS.find(({value}) => value === 'crosscorrelation')?.disabled,
        ).toBe(true)
        expect(
            DISPLAY_OPTIONS.find(({value}) => value === 'fullSpectrum')?.disabled,
        ).toBe(true)
    })
})
