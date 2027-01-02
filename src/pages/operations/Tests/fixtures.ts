import type {AcousticSeriesItem, GetAcousticSeriesResponse} from '../api/acoustic-series-repository'
import type {
    DspDisplaySeriesItem,
    DspInlineResult,
    DspResultItem,
    RunDspAssemblyResponse,
} from '../api/dsp-execution-repository'
import type {
    GetDspVisualizationResponse,
    VisualizationSeriesItem,
} from '../api/dsp-visualization-repository'
import type {AssemblyRecord} from '../model/assembly'
import type {GraphCapabilities} from '../model/calculations-graph'
import type {
    CanonicalAcousticPeriod,
    CanonicalAcousticRecord,
    OperationsAcousticPeriod,
    OperationsSpectraEntry,
} from '../model/canonical-acoustics'

export const testTimestamp = '2026-12-10T12:58:07.000000Z'
export const testSha256 = 'A'.repeat(64)

function encodeBytes(bytes: Uint8Array): string {
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary)
}

export function float64Payload(values: number[]): string {
    const bytes = new Uint8Array(values.length * 8)
    const view = new DataView(bytes.buffer)
    values.forEach((value, index) => view.setFloat64(index * 8, value, true))
    return encodeBytes(bytes)
}

export function float32Payload(values: number[]): string {
    const bytes = new Uint8Array(values.length * 4)
    const view = new DataView(bytes.buffer)
    values.forEach((value, index) => view.setFloat32(index * 4, value, true))
    return encodeBytes(bytes)
}

export function makePeriod(
    overrides: Partial<CanonicalAcousticPeriod> = {},
): CanonicalAcousticPeriod {
    return {
        source: 'archive',
        ts: testTimestamp,
        objectIdKnown: false,
        objectId: null,
        ...overrides,
    }
}

export function makeOperationsPeriod(
    overrides: Partial<OperationsAcousticPeriod> = {},
): OperationsAcousticPeriod {
    return {
        source: 'archive',
        ts: testTimestamp,
        objectIdKnown: false,
        objectId: null,
        ...overrides,
    }
}

export function makeRecord(
    overrides: Partial<CanonicalAcousticRecord> = {},
): CanonicalAcousticRecord {
    return {
        source: 'archive',
        recordKind: 'vector',
        recordId: 995,
        pointNo: 1,
        sourcePointNo: 1,
        direction: 1,
        devType: 1,
        acsType: 2,
        acsMode: 1,
        units: 2,
        scale: 0,
        upperFreq: 16000,
        lowHigh: null,
        sourceComment: '',
        value: null,
        payloadSha256: testSha256,
        ...overrides,
    }
}

export function makeEntry(overrides: Partial<OperationsSpectraEntry> = {}): OperationsSpectraEntry {
    return {
        ...makeRecord(),
        source: 'archive',
        payloadSha256: testSha256,
        key: 'entry-995',
        uid: 1407,
        aggregateName: 'DV8',
        period: makeOperationsPeriod(),
        ...overrides,
    }
}

export function makeAssembly(overrides: Partial<AssemblyRecord> = {}): AssemblyRecord {
    return {
        id: 7,
        name: 'Центрирование',
        imageIndex: 0,
        typeCode: 0,
        type: 'Common',
        steps: [],
        revision: 1,
        legacySource: {path: '', sha256: ''},
        configurationSupported: true,
        configurationBlockers: [],
        executionSupported: true,
        ...overrides,
    }
}

export function makeCapabilities(
    overrides: Partial<GraphCapabilities> = {},
): GraphCapabilities {
    return {
        rawSeriesEnabled: true,
        dspInlineEnabled: true,
        phaseVisualizationEnabled: true,
        phaseDiffVisualizationEnabled: true,
        autocorrelationEnabled: true,
        densityEnabled: true,
        spectrumVisualizationEnabled: true,
        assemblyDisplayEnabled: true,
        assemblyDisplayExtendedEnabled: true,
        loaded: true,
        ...overrides,
    }
}

export function makeDspResult(overrides: Partial<DspResultItem> = {}): DspResultItem {
    return {
        resultIndex: 0,
        sourceIndex: 0,
        sourceRecord: {
            source: 'archive',
            recordKind: 'vector',
            recordId: 995,
            ts: testTimestamp,
            objectIdKnown: false,
            objectId: null,
            payloadSha256: testSha256,
        },
        pointNo: 1,
        direction: 1,
        acsType: 2,
        acsMode: 1,
        units: 2,
        scale: 0,
        devType: 1,
        upperFreq: 16000,
        numAvg: 1,
        filterFreq: null,
        comment: null,
        sampleCount: 2,
        phaseCount: 0,
        payloadSha256: testSha256,
        phaseSha256: testSha256,
        axis: {origin: 0, step: 1, unit: 'ms'},
        completedSteps: [],
        calculated: true,
        ...overrides,
    }
}

export function makeInlineResult(overrides: Partial<DspInlineResult> = {}): DspInlineResult {
    return {
        resultIndex: 0,
        values: {
            sampleCount: 2,
            encoding: 'float64le-base64',
            payloadBase64: float64Payload([1, 2]),
            payloadSha256: testSha256,
        },
        phases: null,
        ...overrides,
    }
}

export function makeDisplaySeriesItem(
    overrides: Partial<DspDisplaySeriesItem> = {},
): DspDisplaySeriesItem {
    return {
        sampleCount: 2,
        encoding: 'float64le-base64',
        payloadBase64: float64Payload([1, 2]),
        payloadSha256: testSha256,
        axis: {origin: 0, step: 1, unit: 'ms'},
        ...overrides,
    }
}

export function makeDspResponse(
    overrides: Partial<RunDspAssemblyResponse> = {},
): RunDspAssemblyResponse {
    return {
        contractVersion: 1,
        status: 'PREVIEW_READY',
        runId: 'run-1',
        expiresAt: null,
        uid: 1407,
        unitId: 'DV8',
        assemblyId: 7,
        assemblyRevision: 1,
        assemblyTypeCode: 0,
        hubId: 'hub-1',
        processId: 1,
        sourceCount: 1,
        sourceRecords: [],
        resultCount: 0,
        results: [],
        inlineResults: [],
        failures: [],
        apiReadCalls: 0,
        legacyNumericParityProven: true,
        databaseWritePerformed: false,
        saveSupported: true,
        cacheRetained: true,
        collectionPreview: undefined,
        resultMode: 'inline',
        oneRequest: true,
        transferComplete: true,
        display: undefined,
        ...overrides,
    }
}

export function makeAcousticSeriesItem(
    overrides: Partial<AcousticSeriesItem> = {},
): AcousticSeriesItem {
    return {
        seriesIndex: 0,
        uid: 1407,
        source: 'archive',
        recordKind: 'vector',
        recordId: 995,
        acsType: 2,
        acsMode: 1,
        sampleCount: 2,
        offset: 0,
        count: 2,
        totalSampleCount: 2,
        encoding: 'float64le-base64',
        payloadBase64: float64Payload([1, 2]),
        payloadSha256: testSha256,
        axis: {available: true, unit: 'ms', origin: 0, step: 1},
        hasMore: false,
        databaseWritePerformed: false,
        ...overrides,
    }
}

export function makeAcousticSeriesResponse(
    overrides: Partial<GetAcousticSeriesResponse> = {},
): GetAcousticSeriesResponse {
    return {
        contractVersion: 1,
        databaseWritePerformed: false,
        status: 'SERIES_READY',
        view: 'full',
        oneRequest: true,
        complete: true,
        hasMore: false,
        uid: 1407,
        seriesCount: 1,
        totalSampleCount: 2,
        series: [makeAcousticSeriesItem()],
        ...overrides,
    }
}

export function makeVisualizationItem(
    overrides: Partial<VisualizationSeriesItem> = {},
): VisualizationSeriesItem {
    return {
        sourceIndices: [0],
        sourceRecordIds: [995],
        sourceUnits: [2],
        sampleCount: 2,
        encoding: 'float64le-base64',
        payloadBase64: float64Payload([1, 2]),
        payloadSha256: testSha256,
        axis: {origin: 0, step: 1, unit: 'Hz'},
        yUnit: null,
        zeroIndex: null,
        phaseSource: null,
        ...overrides,
    }
}

export function makeVisualizationResponse(
    overrides: Partial<GetDspVisualizationResponse> = {},
): GetDspVisualizationResponse {
    return {
        status: 'VISUALIZATION_READY',
        oneRequest: true,
        complete: true,
        seriesCount: 1,
        series: [makeVisualizationItem()],
        sourceRecords: [{source: 'archive', recordKind: 'vector', recordId: 995}],
        kind: 'spectrum',
        options: {},
        saveSupported: false,
        diagnosticEligible: false,
        phasePersistence: false,
        physicalSynchronizationProven: false,
        databaseWritePerformed: false,
        ...overrides,
    }
}
