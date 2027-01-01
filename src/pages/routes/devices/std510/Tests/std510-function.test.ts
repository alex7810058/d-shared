import {expect, test} from 'vitest'

import {readStd510FormFields, type Std510FormFields} from '../model/std510-form'
import {newStd510Item, updateStd510Item} from '../utils/std510-function'

const fields: Std510FormFields = {
    fulcrumNo: 1,
    direction: 'Vert',
    mode: 'Ordinary',
    units: 'Speed',
    upperFreq: 2000,
    filterFreq: 0.5,
    size: 8192,
    synchronized: false,
    comment: '',
    warnLimit: 3,
    alarmLimit: 5,
}

test('приводит отключённый фильтр Legacy к нулю только при изменении профиля ускорения', () => {
    const profile: Std510FormFields = {...fields, units: 'Accel', filterFreq: 20}
    const historical = {...newStd510Item(profile, 'НС1'), id: 18}
    expect(updateStd510Item(historical, {...profile, synchronized: true})).toMatchObject({
        measurementConfig: {standard: {filterFreq: 20}},
    })
    expect(updateStd510Item(historical, {...profile, size: 16384})).toMatchObject({
        measurementConfig: {standard: {filterFreq: 0, size: 16384}},
    })
})

test('формирует первую функцию с сохранённым обозначением агрегата и полями СТД-510', () => {
    expect(newStd510Item(fields, ' НС1 %%1')).toMatchObject({
        id: -1,
        tagAddr: 'STD510 F01 Vert Ordinary',
        deviceId: null,
        devicePath: null,
        measurementConfig: {
            standard: {
                legacyAggregateIdentity: 'НС1',
                legacyDeviceTypeField: 22,
                legacyComment: '01вНС1__ Си2000п;|',
                legacyDirectionField: 1,
                legacyUnitsField: 2,
                filterFreq: 0.5,
                warnLimit: 3,
                alarmLimit: 5,
            },
        },
    })
})

test('при правке сохраняет ID, адрес, приборную привязку и старшие биты', () => {
    const item = {...newStd510Item(fields, 'НС1'), id: 18, deviceId: 7, devicePath: '1'}
    const standard = {...item.measurementConfig.standard, legacySynchField: 0x30}
    const edited = updateStd510Item(
        {...item, measurementConfig: {standard}},
        {
            ...fields,
            mode: 'Rounded',
            units: 'Accel',
            upperFreq: 1000,
            filterFreq: 20,
            synchronized: true,
        },
    )
    expect(edited).toMatchObject({
        id: 18,
        tagAddr: item.tagAddr,
        deviceId: 7,
        devicePath: '1',
        measurementConfig: {
            standard: {
                legacyModeField: 2,
                legacyUnitsField: 1,
                legacySynchField: 0x31,
                legacyComment: '01вНС1__ Си1000о20.0;|',
                warnLimit: 3,
            },
        },
    })
})

test('сохраняет ручное имя отдельно от комментария и возвращает стандартное при очистке', () => {
    const added = newStd510Item({...fields, customRouteName: ' Обход насоса '}, 'НС1')
    const original = {
        ...added,
        raw: {},
        measurementConfig: {
            standard: {
                ...added.measurementConfig.standard,
                legacyComment: '01вНС1__ Си2000п;Частота из эталона|[3/5]|пометка',
            },
        },
    }
    expect(original.measurementConfig.standard).toMatchObject({displayName: 'Обход насоса'})
    expect(readStd510FormFields(original)).toMatchObject({
        customRouteName: 'Обход насоса',
        comment: 'Частота из эталона',
    })
    const edited = updateStd510Item(original, {
        ...fields,
        customRouteName: '',
        upperFreq: 1000,
    })
    expect(edited).toMatchObject({
        measurementConfig: {
            standard: {
                displayName: null,
                legacyComment: '01вНС1__ Си1000п;Частота из эталона|[3/5]|пометка',
            },
        },
    })
})

test('переименование сохраняет нестандартные исходные коды измерения', () => {
    const original = newStd510Item(fields, 'НС1')
    const standard = {...original.measurementConfig.standard, legacySynchField: 0x32}

    expect(
        updateStd510Item(
            {...original, measurementConfig: {standard}},
            {...fields, customRouteName: 'Сигнал насоса'},
        ),
    ).toMatchObject({measurementConfig: {standard: {...standard, displayName: 'Сигнал насоса'}}})
})
