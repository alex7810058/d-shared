import {expect, test} from 'vitest'

import type {JsonObject, RouteItem} from '../../../model/types'
import {
    readStd3300FormFields,
    std3300ScalarModes,
    updateStd3300MeasurementConfig,
} from './std3300-form'

function inherited(fields: JsonObject): RouteItem {
    const standard = {
        deviceType: 'STD3300',
        legacyDeviceTypeField: 18,
        legacyInputField: 8,
        legacyScaleField: 39,
        fulcrumNo: 1,
        direction: 'Vert',
        filterFreq: 5,
        upperFreq: 500,
        avgCount: 1,
        legacyComment: '01вTEST_ Функция;выбор|[6/9]',
        ...fields,
    }
    return {
        id: 1,
        enabled: true,
        tagAddr: null,
        sortOrder: 0,
        raw: {},
        measurementConfig: {standard},
    }
}

test.each(std3300ScalarModes)('сохраняет режим %s после СТД-3300 → Falcon → СТД-3300', (mode) => {
    const codes = {
        WaveRms: 39,
        WavePeak: 40,
        WavePeakToPeak: 41,
        AbsoluteRms: 36,
        AbsolutePeak: 28,
        AbsolutePeakToPeak: 29,
        PeakFactor: 26,
        Excess: 25,
        Asymmetry: 38,
        Frequency: 23,
        Phase: 24,
    }
    const units = [23, 24, 25, 26, 38].includes(codes[mode]) ? 'Unknown' : 'Speed'
    const item = inherited({
        inputKind: 'Scalar',
        legacyTypeField: 3,
        legacyModeField: codes[mode],
        mode,
        units,
        size: 1,
    })
    const fields = readStd3300FormFields(item)!
    expect(fields).toMatchObject({
        mode,
        units,
        avgCount: 0,
        size: null,
        warnLimit: 6,
        alarmLimit: 9,
    })
    const edited = updateStd3300MeasurementConfig(item.measurementConfig, {...fields, warnLimit: 7})
    expect(edited.standard).toMatchObject({mode, units, warnLimit: 7, frequencyComment: 'выбор'})
    expect(edited.standard).not.toHaveProperty('legacyComment')
    expect(edited.standard).toMatchObject({
        upperFreq: [23, 24].includes(codes[mode]) ? 500 : 1000,
        filterFreq: 5,
    })
})

test.each(['Accel', 'mm', 'PhaseDegree', 'ShiftPercent'])(
    'явная правка сигнала %s снимает старые коды',
    (units) => {
        const item = inherited({
            inputKind: 'Signal',
            legacyTypeField: 2,
            legacyModeField: 1,
            mode: 'Ordinary',
            units,
            legacyUnitsField: (
                {Accel: 1, mm: 3, PhaseDegree: 17, ShiftPercent: 20} as Record<string, number>
            )[units]!,
            upperFreq: 1000,
            size: 8192,
            input: 'PlugAndPlay',
            signalValueType: 'Rms',
            synchronization: 'Free',
        })
        const fields = readStd3300FormFields(item)!
        expect(fields).toMatchObject({
            mode: 'Ordinary',
            units: 'Accel',
            warnLimit: 6,
            alarmLimit: 9,
        })
        const edited = updateStd3300MeasurementConfig(item.measurementConfig, {
            ...fields,
            units: 'Speed',
        })
        expect(edited.standard).toMatchObject({units: 'Speed', frequencyComment: 'выбор'})
        expect(edited.standard).not.toHaveProperty('legacyUnitsField')
        expect(edited.standard).not.toHaveProperty('legacyComment')
        expect(item.measurementConfig.standard).toMatchObject({units})
    },
)
