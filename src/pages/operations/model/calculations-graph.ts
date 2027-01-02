import type {GetAcousticSeriesParams} from '../api/acoustic-series-repository'
import type {RunDspAssemblyInput} from '../api/dsp-execution-repository'
import type {
    GetDspVisualizationParams,
    VisualizationKind,
} from '../api/dsp-visualization-repository'
import type {AssemblyRecord} from './assembly'
import {toDspSelector, toSeriesSelector, type DisplayType} from './calculations'
import type {OperationsSpectraEntry} from './canonical-acoustics'

/** Capabilities, необходимые для графических действий вкладки «Расчёты» (F12). */
export interface GraphCapabilityFlags {
    rawSeriesEnabled: boolean
    dspInlineEnabled: boolean
    phaseVisualizationEnabled: boolean
    phaseDiffVisualizationEnabled: boolean
    autocorrelationEnabled: boolean
    densityEnabled: boolean
    spectrumVisualizationEnabled: boolean
    assemblyDisplayEnabled: boolean
    assemblyDisplayExtendedEnabled: boolean
}

export interface GraphCapabilities extends GraphCapabilityFlags {
    loaded: boolean
}

export type RequestKind = 'series' | 'dsp' | 'visualization'

export interface RequestState {
    isPending: boolean
    kind: RequestKind | null
    data: unknown
    error: Error | null
}

export const initialRequestState: RequestState = {
    isPending: false,
    kind: null,
    data: null,
    error: null,
}

export interface StateInfo {
    status: string | null
    runId: string | null
    cacheRetained: boolean | null
    saveSupported: boolean | null
    failuresCount: number | null
    displayStatus: string | null
    displayReason: string | null
}

export const initialStateInfo: StateInfo = {
    status: null,
    runId: null,
    cacheRetained: null,
    saveSupported: null,
    failuresCount: null,
    displayStatus: null,
    displayReason: null,
}

export interface RequestLogEntry {
    'Акустические данные': OperationsSpectraEntry
    Отображение: string
    Сборка: string | null
    request: unknown
    response: unknown
}

/** Опции селекта типа отображения: значение, подпись, доступность. */
export const DISPLAY_OPTIONS: Array<{value: string; label: string; disabled?: boolean}> = [
    {value: 'none', label: 'Не выбрано'},
    {value: 'signal', label: 'Сигнал'},
    {value: 'spectrum', label: 'Спектр'},
    {value: 'phase', label: 'Фаза'},
    {value: 'phaseDiff', label: 'Разность фаз'},
    {value: 'autocorrelation', label: 'Автокорреляция'},
    {value: 'distribution', label: 'Плотность распределения'},
    {value: 'bispectrum', label: 'Биспектры', disabled: true},
    {value: 'crosscorrelation', label: 'Взаимная корреляция', disabled: true},
    {value: 'orbit', label: 'Орбита', disabled: true},
    {value: 'fullSpectrum', label: 'Полный спектр', disabled: true},
]

export const DISPLAY_LABELS: Record<DisplayType, string> = {
    none: 'Не выбрано',
    signal: 'Сигнал',
    spectrum: 'Спектр',
    phase: 'Фаза',
    phaseDiff: 'Разность фаз',
    autocorrelation: 'Автокорреляция',
    distribution: 'Плотность распределения',
}

/** Подписи оси Y по kind графика из ответа API (F12). */
export const DISPLAY_Y_LABELS: Record<string, string> = {
    signal: 'Амплитуда',
    spectrum: 'Амплитуда, спектр',
    phase: 'Фаза, град',
    phaseDifference: 'Разность фаз, град',
    autocorrelation: 'Автокорреляция',
    density: 'Плотность распределения',
}

interface DisplayConfig {
    /** kind для getDspVisualization и runDspAssembly.display (F12). */
    kind: VisualizationKind
    options: Record<string, unknown>
    /** Capability для standalone getDspVisualization без сборки. */
    capability: keyof GraphCapabilityFlags
    /** Capability для display при выбранной сборке (F12 assemblyDisplay/Extended). */
    assemblyCapability: 'assemblyDisplayEnabled' | 'assemblyDisplayExtendedEnabled'
}

/**
 * Конфигурация поддерживаемых типов отображения (F12 раздел 0).
 * fullSpectrum, crossCorrelation, orbit, bicoherence временно disabled в UI
 * и не включены в маршрутизацию.
 */
export const DISPLAY_CONFIG: Record<string, DisplayConfig> = {
    spectrum: {
        kind: 'spectrum',
        options: {},
        capability: 'spectrumVisualizationEnabled',
        assemblyCapability: 'assemblyDisplayEnabled',
    },
    phase: {
        kind: 'phase',
        options: {amplLevel: 0.5},
        capability: 'phaseVisualizationEnabled',
        assemblyCapability: 'assemblyDisplayEnabled',
    },
    phaseDiff: {
        kind: 'phaseDifference',
        options: {amplLevel: 0.5},
        capability: 'phaseDiffVisualizationEnabled',
        assemblyCapability: 'assemblyDisplayExtendedEnabled',
    },
    autocorrelation: {
        kind: 'autocorrelation',
        options: {biased: true, normalized: true},
        capability: 'autocorrelationEnabled',
        assemblyCapability: 'assemblyDisplayExtendedEnabled',
    },
    distribution: {
        kind: 'density',
        options: {},
        capability: 'densityEnabled',
        assemblyCapability: 'assemblyDisplayExtendedEnabled',
    },
}

export interface GraphRequestInput {
    uid: number
    unitId: string | undefined
    entry: OperationsSpectraEntry
    assembly: AssemblyRecord | null
    displayType: DisplayType
}

/** Дескриптор запроса графика: метод API и точные параметры. */
export type GraphRequest =
    | {kind: 'series'; method: 'getAcousticSeries'; params: GetAcousticSeriesParams}
    | {kind: 'dsp'; method: 'runDspAssembly'; params: RunDspAssemblyInput}
    | {kind: 'visualization'; method: 'getDspVisualization'; params: GetDspVisualizationParams}

function requiredUnitId(unitId: string | undefined): string {
    if (!unitId) throw new Error('Не задан unitId агрегата')
    return unitId
}

function hasValidAggregate(uid: number, entry: OperationsSpectraEntry): boolean {
    return Number.isSafeInteger(uid) && uid > 0 && entry.uid === uid
}

function isDisplayCompatible(entry: OperationsSpectraEntry, displayType: DisplayType): boolean {
    if (displayType === 'none' || entry.recordKind !== 'vector') return false
    if (displayType === 'signal') return entry.acsType === 2
    if (displayType === 'spectrum') return entry.acsType === 1 || entry.acsType === 2
    return entry.acsType === 2
}

/**
 * Строит дескриптор запроса графика по матрице F12 раздела 0.
 *
 * С выбранной сборкой — всегда runDspAssembly с display={kind,options}
 * (график возвращается в Data.display.series).
 * Без сборки:
 * - signal → getAcousticSeries view="full"
 * - spectrum → getDspVisualization kind="spectrum" для сигнала (acsType=2);
 *   для готового спектра (acsType=1) → getAcousticSeries view="full"
 * - специальные графики → getDspVisualization с соответствующим kind
 *
 * Возвращает null для 'none' и неподдерживаемых типов отображения.
 * Чистая функция без React и runtime-зависимостей от API-слоя.
 */
export function buildGraphRequest(input: GraphRequestInput): GraphRequest | null {
    const {uid, unitId, entry, assembly, displayType} = input
    if (!hasValidAggregate(uid, entry)) throw new Error('Некорректный uid агрегата')
    if (displayType === 'none') return null
    if (assembly !== null && !assembly.configurationSupported) return null
    if (!isDisplayCompatible(entry, displayType)) return null

    if (displayType === 'signal') {
        if (assembly !== null) {
            return {
                kind: 'dsp',
                method: 'runDspAssembly',
                params: {
                    uid,
                    unitId: requiredUnitId(unitId),
                    assemblyId: assembly.id,
                    expectedRevision: assembly.revision,
                    records: [toDspSelector(entry)],
                    display: {kind: 'signal', options: {}},
                },
            }
        }
        return {
            kind: 'series',
            method: 'getAcousticSeries',
            params: {uid, view: 'full', records: [toSeriesSelector(entry)]},
        }
    }

    const config = DISPLAY_CONFIG[displayType]
    if (!config) return null

    if (assembly !== null) {
        return {
            kind: 'dsp',
            method: 'runDspAssembly',
            params: {
                uid,
                unitId: requiredUnitId(unitId),
                assemblyId: assembly.id,
                expectedRevision: assembly.revision,
                records: [toDspSelector(entry)],
                display: {kind: config.kind, options: config.options},
            },
        }
    }

    // Готовый амплитудный спектр читается как есть, без пересчёта
    if (displayType === 'spectrum' && entry.acsType === 1) {
        return {
            kind: 'series',
            method: 'getAcousticSeries',
            params: {uid, view: 'full', records: [toSeriesSelector(entry)]},
        }
    }

    return {
        kind: 'visualization',
        method: 'getDspVisualization',
        params: {
            uid,
            unitId: requiredUnitId(unitId),
            kind: config.kind,
            options: config.options,
            records: [toDspSelector(entry)],
        },
    }
}

/** Проверяет capabilities для запроса графика (F12 «Совместимость по capabilities»). */
export function isGraphRequestEnabled(
    input: GraphRequestInput,
    caps: GraphCapabilities,
): boolean {
    const {uid, displayType, assembly, entry} = input
    if (!caps.loaded || !hasValidAggregate(uid, entry) || displayType === 'none') return false
    if (!isDisplayCompatible(entry, displayType)) return false

    if (assembly !== null) {
        if (!assembly.configurationSupported) return false
        if (!caps.dspInlineEnabled) return false
        if (displayType === 'signal') return caps.assemblyDisplayEnabled
        const config = DISPLAY_CONFIG[displayType]
        if (!config) return false
        return caps[config.assemblyCapability]
    }

    if (displayType === 'signal') return caps.rawSeriesEnabled
    if (displayType === 'spectrum' && entry.acsType === 1) return caps.rawSeriesEnabled
    const config = DISPLAY_CONFIG[displayType]
    if (!config) return false
    return caps[config.capability]
}
