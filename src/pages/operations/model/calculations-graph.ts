import type {SpectraEntry} from '@/features/measurement-selection'

import type {GetAcousticSeriesParams} from '../api/acoustic-series-repository'
import type {RunDspAssemblyInput} from '../api/dsp-execution-repository'
import type {GetDspVisualizationParams, VisualizationKind} from '../api/dsp-visualization-repository'
import type {AssemblyRecord} from './assembly'
import {toDspSelector, toSeriesSelector, type DisplayType} from './calculations'

/** Минимальный набор capabilities, необходимый для разрешения графических действий. */
export interface GraphCapabilityFlags {
    rawSeriesEnabled: boolean
    dspInlineEnabled: boolean
    phaseVisualizationEnabled: boolean
    phaseDiffVisualizationEnabled: boolean
    autocorrelationEnabled: boolean
    densityEnabled: boolean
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
}

export const initialStateInfo: StateInfo = {
    status: null,
    runId: null,
    cacheRetained: null,
    saveSupported: null,
    failuresCount: null,
}

export interface RequestLogEntry {
    'Акустические данные': SpectraEntry
    'Отображение': string
    'Сборка': string | null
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

/** Подписи оси Y для специальных визуализаторов. */
export const VISUALIZATION_LABELS: Record<string, string> = {
    phase: 'Фаза, град',
    phaseDiff: 'Разность фаз, град',
    autocorrelation: 'Автокорреляция',
    distribution: 'Плотность распределения',
}

type VisualizationCapability =
    | 'phaseVisualizationEnabled'
    | 'phaseDiffVisualizationEnabled'
    | 'autocorrelationEnabled'
    | 'densityEnabled'

/** Маппинг displayType → kind/options API getDspVisualization и требуемая capability. */
export const VISUALIZATION_CONFIG: Record<
    string,
    {kind: VisualizationKind; options: Record<string, unknown>; capability: VisualizationCapability}
> = {
    phase: {
        kind: 'phase',
        options: {amplLevel: 0.5},
        capability: 'phaseVisualizationEnabled',
    },
    phaseDiff: {
        kind: 'phaseDifference',
        options: {amplLevel: 0.5},
        capability: 'phaseDiffVisualizationEnabled',
    },
    autocorrelation: {
        kind: 'autocorrelation',
        options: {biased: true, normalized: true},
        capability: 'autocorrelationEnabled',
    },
    distribution: {
        kind: 'density',
        options: {},
        capability: 'densityEnabled',
    },
}

export interface GraphRequestInput {
    uid: number
    unitId: string | undefined
    entry: SpectraEntry
    assembly: AssemblyRecord | null
    displayType: DisplayType
}

/** Дескриптор запроса графика: метод API и точные параметры. */
export type GraphRequest =
    | {kind: 'series'; method: 'getAcousticSeries'; params: GetAcousticSeriesParams}
    | {kind: 'dsp'; method: 'runDspAssembly'; params: RunDspAssemblyInput}
    | {kind: 'visualization'; method: 'getDspVisualization'; params: GetDspVisualizationParams}

/**
 * Строит дескриптор запроса графика по выбору пользователя.
 * Возвращает null, если график не выбран (displayType = 'none').
 * Чистая функция без React и runtime-зависимостей от API-слоя — покрывается юнит-тестами.
 */
export function buildGraphRequest(input: GraphRequestInput): GraphRequest | null {
    const {uid, unitId, entry, assembly, displayType} = input
    if (displayType === 'none') return null

    const vizConfig = VISUALIZATION_CONFIG[displayType]
    if (vizConfig) {
        return {
            kind: 'visualization',
            method: 'getDspVisualization',
            params: {
                uid,
                unitId: unitId ?? '',
                kind: vizConfig.kind,
                options: vizConfig.options,
                records: [toDspSelector(entry)],
            },
        }
    }

    if (assembly !== null) {
        return {
            kind: 'dsp',
            method: 'runDspAssembly',
            params: {
                uid,
                unitId: unitId ?? '',
                assemblyId: assembly.id,
                expectedRevision: assembly.revision,
                entries: [entry],
            },
        }
    }

    return {
        kind: 'series',
        method: 'getAcousticSeries',
        params: {
            uid,
            unitId,
            view: 'full',
            records: [toSeriesSelector(entry)],
        },
    }
}

/** Проверяет, разрешено ли выполнение запроса текущими capabilities. */
export function isGraphRequestEnabled(
    input: GraphRequestInput,
    caps: GraphCapabilityFlags,
): boolean {
    if (input.displayType === 'none') return false
    const config = VISUALIZATION_CONFIG[input.displayType]
    if (config) return caps[config.capability]
    return input.assembly !== null ? caps.dspInlineEnabled : caps.rawSeriesEnabled
}
