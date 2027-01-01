import {
    diagnosticParameterScheme,
    diagnosticParameterTypes,
    parameterName,
    type CatalogItem,
} from '@/entities/catalog'

import {detailRecord, detailText} from '../utils/utils'
import {defaultParameterFlags, readParameterFlags} from './diagnostic-parameter-flags'
import {modelOptions, scalarOptions} from './diagnostic-parameter-options'

const emptyParameterDraft = {
    ...defaultParameterFlags,
    name: '',
    scheme: '4',
    target: '3',
    model: '0',
    power: '2',
    high: '',
    low: '',
    left: '',
    right: '',
    subParameters: '',
    mainParameter: '',
    algorithm: '',
    gearFrequency: '',
    scalar: '',
    averaging: '1',
    channel: '',
    manualInput: false,
}

export type ParameterDraft = typeof emptyParameterDraft
export type ParameterEdit =
    | {mode: 'new'; selected?: CatalogItem | null}
    | {mode: 'copy' | 'edit'; item: CatalogItem}

function text(...values: unknown[]) {
    return values.map(detailText).find(Boolean)
}

/** Читает поля всех трёх форматов, не подставляя начальные значения формы. */
export function readParameterDraft(item: CatalogItem, catalog: CatalogItem[]) {
    const d = detailRecord(item.details)
    const limits = detailRecord(d.limits)
    const low = detailRecord(limits.low)
    const high = detailRecord(limits.high)
    const limit = (stored: Record<string, unknown>, typed: unknown, fallback: unknown) =>
        stored.resolution === 'catalog-edit'
            ? detailText(stored.effectiveScript)
            : text(typed, stored.effectiveScript, stored.dumpScript, fallback)
    const roi = detailRecord(d.roi)
    const recursion = detailRecord(d.recursion)
    const processor = detailRecord(d.processor)
    const scheme = diagnosticParameterScheme(d)
    const flags = readParameterFlags(d)
    const signal = scheme === '12' || scheme === '13'
    const useCenter = !signal && d.zoneInputMode === 'centerHalfWidth'
    const resolveDependency = (value: unknown) => {
        const id = detailText(value)
        const dependency = catalog.find((parameter) => String(parameter.id) === id)
        return dependency ? parameterName(dependency) : id
    }
    const subParameters = recursion.subParametersScript ?? d.subParameters
    const model = text(d.model, d.modelType)
    const scalar = text(d.scalarParamType)
    const legacyScalarCodes: Record<string, string> = {
        'Колич. коэф. кл': '34',
        'Энерг. коэф. кл': '35',
    }
    return {
        ...flags,
        name: parameterName(item),
        scheme,
        target: text(d.targetEntryNumber),
        model: modelOptions.find(({label}) => label === model)?.value ?? model,
        power: text(d.polynomialPower, d.maxDegree),
        high: limit(high, limits.highScript, d.threshold),
        low: limit(low, limits.lowScript, d.lowerThreshold),
        left: text(
            signal ? d.signalZoneStart : useCenter ? d.interestCenterValue : null,
            roi.leftBoundScript,
        ),
        right: text(
            signal ? d.signalZoneEnd : useCenter ? d.interestHalfWidthValue : null,
            roi.rightBoundScript,
        ),
        subParameters: Array.isArray(subParameters)
            ? subParameters.map(resolveDependency).filter(Boolean).join(', ')
            : text(subParameters),
        mainParameter: text(recursion.mainParameterScript) ?? resolveDependency(d.mainParameter),
        algorithm: text(d.algorithm, processor.algorithm),
        gearFrequency: text(d.gearMeshFrequencyScript),
        scalar:
            scalar === undefined
                ? undefined
                : (scalarOptions.find(({label}) => label === scalar)?.value ??
                  legacyScalarCodes[scalar] ??
                  scalar),
        averaging: text(d.signalAveragingCount),
        channel: text(d.channelId, d.techChannelId),
        manualInput:
            typeof d.manualInput === 'boolean'
                ? d.manualInput
                : d.techOutputMode === 'manual'
                  ? true
                  : d.techOutputMode === 'archive'
                    ? false
                    : undefined,
    }
}

/** Для нового ДП берёт только тип выделенной записи, для копии переносит настройки примера. */
export function initialParameterDraft(edit: ParameterEdit, catalog: CatalogItem[]): ParameterDraft {
    if (edit.mode === 'new') {
        const scheme = diagnosticParameterScheme(edit.selected?.details)
        return {
            ...emptyParameterDraft,
            gearFrequency: '1',
            scheme: diagnosticParameterTypes.some(({value}) => value === scheme)
                ? scheme
                : emptyParameterDraft.scheme,
        }
    }
    const draft = {...emptyParameterDraft}
    const data: Partial<ParameterDraft> = readParameterDraft(edit.item, catalog)
    function copy<K extends keyof ParameterDraft>(key: K) {
        const value = data[key]
        if (value !== undefined) draft[key] = value
    }
    for (const key of Object.keys(draft) as (keyof ParameterDraft)[]) copy(key)
    if (edit.mode === 'copy') draft.name = ''
    if (draft.scheme === '11') {
        draft.high = ''
        draft.low = ''
    }
    return draft
}

/** Различает схемы, которые используют спектр, сигнал, зависимости или внешний ввод. */
export function parameterSchemeGroups(scheme: string, scalar?: string) {
    const special = ['1', '10', '11', '12', '13'].includes(scheme)
    const signal = scheme === '12' || scheme === '13'
    const dependencies = scheme === '7' || scheme === '8'
    return {
        spectrum: !special,
        signal,
        dependencies,
        spectralZone: !special && !dependencies,
        functional: scheme === '1',
        tech: scheme === '10',
        scalar: scheme === '11',
        scalarVibration:
            scheme === '11' && ['21', '25', '26', '27', '28', '29', '33'].includes(scalar ?? ''),
    }
}
