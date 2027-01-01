import {expect, test} from 'vitest'

import {parseDiagnosisHistory} from './diagnosis-repository'

function read(result: Record<string, unknown>, run: Record<string, unknown> = {}) {
    const resultPayload = {legacyStates: [], ...result}
    return parseDiagnosisHistory(
        [{...run, uid: 7, date: '2026-12-28', technical: {resultPayload}}],
        7,
    )?.spinFrequencies
}

test('берёт последнюю SpinFreq опоры из выбранного расчёта, не усредняет и не подменяет SlideFreq', () => {
    const legacyDParams = [
        {name: 'SpinFreq', pointNo: 3, value: 10.1},
        {name: 'SpinFreq', pointNo: 2, value: 25.5},
        {name: 'SpinFreq', pointNo: 3, value: 11.2},
        {name: 'SlideFreq', pointNo: 2, value: 0.02},
        {name: 'SpinFreq', pointNo: 0, value: 50},
        {name: 'SpinFreq', pointNo: 4, value: '23'},
        {name: 'SpinFreq', pointNo: 2, value: Number.POSITIVE_INFINITY},
    ]
    expect(
        read({legacyDParams}, {legacyDParams: [{name: 'SpinFreq', pointNo: 2, value: 99}]}),
    ).toEqual({2: 25.5, 3: 11.2})
})

test('читает варианты имён полей технического результата и нормализованную выдачу истории', () => {
    expect(read({LegacyDParams: [{Name: 'SpinFreq', PointNo: 1, Value: 13}]})).toEqual({1: 13})
    expect(read({legacy_dparams: [{name: 'SpinFreq', pt_no: 3, d_value: 29.25}]})).toEqual({
        3: 29.25,
    })
    expect(
        read({}, {legacyDParams: [{rowKind: 'SpinFreq', name: 'SpinFreq', pointNo: 5, value: 20}]}),
    ).toEqual({5: 20})
})

test('названия R1 и R2 в архиве относятся к первому и второму радиальному направлениям', () => {
    const resultPayload = {
        legacyStates: [],
        states: ['R1', 'R2'].map((name, i) => ({
            processorName: name + '.Виброскорость',
            locatorFulcrumNo: 2,
            status: 'Calculated',
            value: i + 3,
        })),
    }
    const diagnosis = parseDiagnosisHistory(
        [{uid: 7, date: '2026-12-28', technical: {resultPayload}}],
        7,
    )
    expect(diagnosis?.vibrations).toEqual([
        {direction: 'В', fulcrumNumber: 2, value: 3},
        {direction: 'Г', fulcrumNumber: 2, value: 4},
    ])
})
