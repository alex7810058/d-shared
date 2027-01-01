import type {EditorConfigFields} from '../../../model/editor-config'
import {falconDirectUpperFreq, falconSignalSizes} from '../../falcon/model/falcon-form'
import {calculationAverages} from '../../std510/model/std510-calculation'
import {std3300Sizes, std3300UpperFreq} from '../../std3300/model/std3300-form'
import {
    calculationEnvelopeFilters,
    calculationEnvelopeFreqs,
    calculationSizes,
    changeCalculationMode,
} from './calculation-function'
import type {DeviceCalculationFamily} from './calculation-standard-family'

export const deviceCalculationProfiles = {
    STD3300: {frequencies: std3300UpperFreq, signalSizes: std3300Sizes},
    FALCON: {frequencies: falconDirectUpperFreq, signalSizes: falconSignalSizes},
}

type DeviceCalculationProfile = (typeof deviceCalculationProfiles)[DeviceCalculationFamily]

export type CalculationExactField = 'upperFreq' | 'filterFreq' | 'size' | 'avgCount'
type Presets = Record<CalculationExactField, number | undefined>
type Exact = Pick<EditorConfigFields, CalculationExactField>
type Setpoints = {warnLimit: number | null; alarmLimit: number | null}

export interface DeviceCalculationFields {
    body: EditorConfigFields
    exact: Exact
    presets: Presets
    setpoints: Setpoints
}

function exactFields({upperFreq, filterFreq, size, avgCount}: EditorConfigFields): Exact {
    return {upperFreq, filterFreq, size, avgCount}
}

function findPreset(options: readonly number[], exact: Exact[CalculationExactField]) {
    return options.find((option) => option >= Number(exact ?? 0)) ?? options.at(-1)
}

/** Загружает точные поля и выбирает ближайшие варианты, как при открытии функции DiesSP. */
export function loadDeviceCalculationFields(
    body: EditorConfigFields,
    profile: DeviceCalculationProfile,
): DeviceCalculationFields {
    const envelope = body.mode === 'Rounded'
    return {
        body,
        exact: exactFields(body),
        presets: {
            upperFreq: findPreset(
                envelope ? calculationEnvelopeFreqs : profile.frequencies,
                body.upperFreq,
            ),
            filterFreq: findPreset(calculationEnvelopeFilters, body.filterFreq),
            size: findPreset(
                body.inputKind === 'Signal' ? profile.signalSizes : calculationSizes,
                body.size,
            ),
            avgCount: findPreset(calculationAverages, body.avgCount),
        },
        setpoints: {
            warnLimit: body.warnLimit ?? 10,
            alarmLimit: body.alarmLimit ?? 50,
        },
    }
}

/** Переключает тип или режим DiesSP, сохраняя точный ввод отдельно от списков. */
export function changeDeviceCalculationMode(
    state: DeviceCalculationFields,
    kind: string,
    mode: string,
    profile: DeviceCalculationProfile,
): DeviceCalculationFields {
    const previous = state.body
    const exact = previous.inputKind === 'Scalar' ? state.exact : exactFields(previous)
    const setpoints =
        previous.inputKind !== 'Scalar'
            ? state.setpoints
            : previous.mode === 'Phase'
              ? {
                    warnLimit: previous.upperFreq === '' ? null : (previous.upperFreq ?? 10),
                    alarmLimit: previous.filterFreq === '' ? null : (previous.filterFreq ?? 50),
                }
              : {
                    warnLimit: previous.warnLimit === undefined ? 10 : previous.warnLimit,
                    alarmLimit: previous.alarmLimit === undefined ? 50 : previous.alarmLimit,
                }
    const defaults = changeCalculationMode(previous, kind, mode)
    if (kind === 'Scalar') {
        return {
            ...state,
            exact,
            setpoints,
            body: mode === 'Phase' ? defaults : {...defaults, ...setpoints},
        }
    }

    const presets: Presets = {
        ...state.presets,
        upperFreq:
            mode === 'Rounded'
                ? calculationEnvelopeFreqs[1]
                : profile.frequencies[mode === 'Full' ? 4 : 2],
        ...(mode !== 'Full' && {
            filterFreq: mode === 'Rounded' ? calculationEnvelopeFilters[1] : undefined,
        }),
    }
    if (previous.inputKind !== kind) {
        presets.size = kind === 'Signal' ? profile.signalSizes[1] : calculationSizes[2]
        presets.avgCount = calculationAverages[kind === 'Signal' ? 0 : 2]
    }

    return {
        body: {
            ...defaults,
            ...exact,
            frequencyBand: Number(exact.upperFreq) > 1000 ? 'High' : 'Low',
        },
        presets,
        exact,
        setpoints,
    }
}
