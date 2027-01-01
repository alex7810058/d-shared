import {expect, test} from 'vitest'

import type {FalconMeasurement} from '../api/falcon-reception'
import {describeFalconMeasurement} from './falcon-measurement-display'

const measurement: FalconMeasurement = {
    sourceKey: 'falcon:record',
    sourceAggregate: 'NASOS',
    pointNo: 0,
    directionCode: 8,
    functionTypeCode: 1,
    measurementModeCode: 2,
    unitsCode: 1,
    upperFrequencyHz: 500,
    measurementTime: '2026-12-08T15:30:01.000000',
    sampleSize: 64,
    scalarValue: null,
}

test('Falcon показывает имя, единицу и время записи по формату менеджера', () => {
    expect(describeFalconMeasurement(measurement)).toMatchObject({
        name: 'NASOS: 00н_Спектр',
        mode: 'Огибающая',
        direction: 'Второе горизонтальное',
        units: 'Ускорение (м/с²)',
        time: '08.12.2026 15:30:01',
        frequency: '500 Гц',
    })
})

test('Falcon в Win32 OPD учитывает коды формата и не подставляет линейную единицу без масштаба', () => {
    const format = 'native-opd-dies-win32-410'
    expect(describeFalconMeasurement(measurement, format)).toMatchObject({
        name: '00NASOS',
        direction: 'Второе горизонтальное или осевой сдвиг',
        units: 'Ускорение',
    })
    expect(describeFalconMeasurement({...measurement, unitsCode: 18}, format).units).toBe(
        'Ускорение (%)',
    )
    expect(describeFalconMeasurement({...measurement, unitsCode: 18}).units).toBe('Нет')
})

test('Falcon показывает размерность и направление Win32 OPD из метаданных исходной записи', () => {
    const format = 'native-opd-dies-win32-410'
    expect(
        describeFalconMeasurement({...measurement, opdScale: 1, opdDeviceType: 7}, format),
    ).toMatchObject({units: 'Ускорение (дБ)', direction: 'Ос.сдвиг'})
    expect(
        describeFalconMeasurement({...measurement, opdScale: 0, opdDeviceType: 16}, format),
    ).toMatchObject({units: 'Ускорение (м/с²)', direction: '2 Горизонтальное'})
})
