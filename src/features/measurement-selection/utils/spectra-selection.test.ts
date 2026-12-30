import {expect, test} from 'vitest'

import type {AcousticRecord} from '../model/spectra'
import {describeAcousticRecord, selectSpectraRange, type SpectraSelection} from './utils'

const keys = ['1', '2', '3', '4', '5']
const empty: SpectraSelection = {keys: [], anchor: null, active: null}

test('подписывает процентные и логарифмические единицы и учитывает тип прибора', () => {
    const record: AcousticRecord = {
        source: 'archive',
        recordKind: 'vector',
        recordId: 1,
        pointNo: 2,
        sourcePointNo: 2,
        direction: 40,
        devType: 7,
        acsType: 1,
        acsMode: 1,
        units: 19,
        scale: 0,
        upperFreq: 1000,
        lowHigh: 0,
        sourceComment: '',
        value: null,
    }
    expect(describeAcousticRecord(record)).toContain('ос. сдвиг 2')
    expect(describeAcousticRecord(record)).toContain('%')
    expect(describeAcousticRecord({...record, scale: 1, units: 2})).toContain('Скор(дБ)')
    expect(describeAcousticRecord({...record, direction: 3, devType: -1})).toContain('верт./гор.')
})

test('выбирает диапазон в обе стороны и добавляет его к выделению с Ctrl+Shift', () => {
    const start = selectSpectraRange(empty, keys, '5', 'single')
    expect(selectSpectraRange(start, keys, '2', 'range').keys).toEqual(['2', '3', '4', '5'])
    const separate = selectSpectraRange(
        selectSpectraRange(empty, keys, '1', 'single'),
        keys,
        '3',
        'toggle',
    )
    expect(selectSpectraRange(separate, keys, '5', 'extend').keys).toEqual(['1', '3', '4', '5'])
})

test.each([
    [30, 'Гармоники'],
    [36, 'СКЗ в абсолютной полосе'],
    [39, 'СКЗ по волне'],
    [52, 'Эксцесс огибающей'],
    [999, 'режим 999'],
])('показывает название режима скалярного параметра %s', (acsMode, mode) => {
    const record: AcousticRecord = {
        source: 'archive',
        recordKind: 'scalar',
        recordId: 1,
        pointNo: 2,
        sourcePointNo: 2,
        direction: 1,
        devType: 18,
        acsType: 3,
        acsMode,
        units: 2,
        scale: 0,
        upperFreq: 0,
        lowHigh: 0,
        sourceComment: '',
        value: 3.5,
        lowerSetpoint: 4.5,
        upperSetpoint: 7.1,
    }
    expect(describeAcousticRecord(record)).toContain(`ПАРАМЕТР верт. ${mode} Скор(мм/с)`)
})

test('отбрасывает скрытые строки и начинает новый диапазон без видимой начальной строки', () => {
    const start = selectSpectraRange(empty, keys, '1', 'single')
    expect(selectSpectraRange(start, ['2', '3', '4'], '4', 'range')).toEqual({
        keys: ['4'],
        anchor: '4',
        active: '4',
    })
})
