import {expect, test} from 'vitest'

import {
    changeFalconProfile,
    newFalconFormFields,
    readFalconConfigFields,
} from '../model/falcon-form'
import {newFalconItem, updateFalconItem} from '../utils/falcon-function'

const fields = {...newFalconFormFields(1), direction: 'Vert' as const}

test('формирует первую функцию Falcon и сохраняет уставки в формате Legacy ADD', () => {
    expect(newFalconItem(fields, ' НС1 %%1')).toMatchObject({
        id: -1,
        tagAddr: 'Falcon F01 Vert Spectrum Ordinary',
        deviceId: null,
        devicePath: null,
        measurementConfig: {
            standard: {
                legacyAggregateIdentity: 'НС1',
                deviceType: 'Falcon',
                input: null,
                scale: null,
                legacyDeviceTypeField: 16,
                legacyDirectionField: 1,
                legacyTypeField: 1,
                legacyModeField: 1,
                legacyUnitsField: 1,
                legacyScaleField: 1,
                legacyGainField: 128,
                legacyInputField: 50,
                analysisOverlapPercent: 50,
                legacyComment: '01вНС1__ Сп1000п;|[0.000000/0.000000]',
            },
        },
    })
})

test.each([
    ['Ordinary', 'Spectrum', 0, 0],
    ['Rms', 'Scalar', 2, 2],
    ['Rms', 'Scalar', 10, 2],
] as const)(
    'сохраняет измерительные настройки образца Falcon при добавлении %s',
    (mode, inputKind, highPass, vibrationKind) => {
        const template = {
            ...newFalconItem(fields, 'НС1').measurementConfig.standard,
            inputKind,
            mode,
            legacyComment: `Старый маршрут;Обоснование|[3.000000/5.000000]|${highPass}|${vibrationKind}`,
        }
        const selected = readFalconConfigFields(template)
        if (!selected) throw new Error('Не удалось прочитать параметры Falcon.')
        const saved = newFalconItem(
            {...selected, fulcrumNo: 2, direction: 'Horz', comment: ''},
            'НС1',
        )
        expect(readFalconConfigFields(saved.measurementConfig.standard)).toMatchObject({
            highPass,
            vibrationKind,
            comment: '',
        })
    },
)

test('при добавлении дефекта не переносит неприменимые настройки образца Falcon', () => {
    const saved = newFalconItem(
        {...fields, inputKind: 'Scalar', mode: 'Bearing', highPass: 2, vibrationKind: 2},
        'НС1',
    )
    expect(saved.measurementConfig.standard.legacyComment).toBe(
        '01вНС1__ СкDEF;|[0.000000/0.000000]',
    )
})

test('меняет профиль и сохраняет ID, адрес, приборную привязку и старшие биты', () => {
    const item = {...newFalconItem(fields, 'НС1'), id: 18, deviceId: 7, devicePath: '1'}
    const standard = {
        ...item.measurementConfig.standard,
        legacyDirectionField: 0x61,
        legacyGainField: 0xa0,
        legacySynchField: 0x30,
    }
    const edited = updateFalconItem(
        {...item, measurementConfig: {standard}},
        {
            ...fields,
            inputKind: 'Scalar',
            mode: 'Rms',
            units: 'Speed',
            sensor: 3,
            size: 1,
            overlap: 75,
            synchronized: true,
            warnLimit: 3,
            alarmLimit: 5,
            highPass: 2,
            vibrationKind: 2,
        },
    )
    expect(edited).toMatchObject({
        id: 18,
        tagAddr: item.tagAddr,
        deviceId: 7,
        devicePath: '1',
        measurementConfig: {
            standard: {
                inputKind: 'Scalar',
                mode: 'Rms',
                units: 'Speed',
                legacyDirectionField: 0x61,
                legacyGainField: 0xa0,
                legacySynchField: 0x31,
                legacyTypeField: 3,
                legacyModeField: 21,
                legacyUnitsField: 2,
                legacyScaleField: 3,
                legacyInputField: 75,
                analysisOverlapPercent: 75,
                legacyComment: '01вНС1__ СкVibr;|[3.000000/5.000000]|2|2',
            },
        },
    })
})

test('при смене уставки сохраняет исторический профиль и остальные части комментария', () => {
    const item = {...newFalconItem(fields, 'НС1'), id: 17}
    const {analysisOverlapPercent, ...original} = item.measurementConfig.standard
    expect(analysisOverlapPercent).toBe(50)
    const standard = {
        ...original,
        upperFreq: 123,
        alarmLimit: 6,
        legacyComment: 'Исторический маршрут;|датчик [0.000000/6.000000]|10|0|дополнение',
    }
    const edited = updateFalconItem(
        {...item, measurementConfig: {standard}},
        {...fields, upperFreq: 123, warnLimit: 2, alarmLimit: 6},
    )
    expect(edited.measurementConfig).toEqual({
        standard: {
            ...standard,
            warnLimit: 2,
            legacyComment: 'Исторический маршрут;|датчик [2.000000/6.000000]|10|0|дополнение',
        },
    })
})

test('при изменении фильтра сохраняет историческую комбинацию измерений и обновляет его дубль', () => {
    const item = newFalconItem(fields, 'НС1')
    const standard = {
        ...item.measurementConfig.standard,
        upperFreq: 123,
        lowerCutoffFrequencyHz: 10,
        legacyComment: 'Исторический маршрут;|датчик [0.000000/0.000000]',
    }
    const edited = updateFalconItem(
        {...item, measurementConfig: {standard}},
        {...fields, upperFreq: 123, highPass: 2},
    )
    expect(edited.measurementConfig).toEqual({
        standard: {
            ...standard,
            lowerCutoffFrequencyHz: 2,
            legacyComment: 'Исторический маршрут;|датчик [0.000000/0.000000]|2|0',
        },
    })
})

test('сохраняет очищенную уставку как ноль по правилу Legacy', () => {
    const item = newFalconItem({...fields, warnLimit: 3, alarmLimit: 5}, 'НС1')
    expect(updateFalconItem(item, {...fields, warnLimit: null, alarmLimit: 5})).toMatchObject({
        measurementConfig: {
            standard: {
                warnLimit: 0,
                alarmLimit: 5,
                legacyComment: '01вНС1__ Сп1000п;|[0.000000/5.000000]',
            },
        },
    })
})

test('при смене типа сохраняет обоснование из Legacy и очищает ручное имя', () => {
    const item = newFalconItem({...fields, customRouteName: 'Мой спектр'}, 'Насос 8')
    const standard = {
        ...item.measurementConfig.standard,
        legacyAggregateIdentity: null,
        legacyComment:
            '01вНасос 8 Сп1000п;Обоснование из стандартного маршрута|[0.000000/0.000000]',
    }
    const original = readFalconConfigFields(standard)
    if (!original) throw new Error('Не удалось прочитать параметры Falcon.')
    expect(original).toMatchObject({
        customRouteName: 'Мой спектр',
        comment: 'Обоснование из стандартного маршрута',
    })
    const updated = updateFalconItem(
        {...item, measurementConfig: {standard}},
        changeFalconProfile(original, 'Signal', 'Ordinary', false),
    )
    expect(updated.measurementConfig).toMatchObject({
        standard: {
            displayName: null,
            legacyComment:
                '01вНасос 8 Си40000п;Обоснование из стандартного маршрута|[0.000000/0.000000]|0|0',
        },
    })
})
