import {expect, test} from 'vitest'

import {parseDiagnosisHistory} from './diagnosis-repository'
test('Номер цели хранится в адресе. Подпись содержит номер опоры и только известное число ссылок', () => {
    const locators = [5, 0, undefined].map((parameterUseCount, i) => ({
        parameterProcessorName: 'Скорость',
        selectedFulcrumNo: 2,
        selectedTargetNo: i + 3,
        selectedRouteItemId: i + 40,
        diagnosisParameterId: i + 5,
        parameterUseCount,
    }))
    const resultPayload = {
        legacyStates: [
            {diagnosisStateId: 1, diagnosisStateName: 'Износ', associations: [{locators}]},
        ],
        states: locators.map((item) => ({
            routeItemId: item.selectedRouteItemId,
            diagnosisParameterId: item.diagnosisParameterId,
            processorName: item.parameterProcessorName,
            locatorFulcrumNo: 2,
            locatorTargetNo: item.selectedTargetNo,
            status: 'Calculated',
            value: 1,
        })),
    }
    const diagnosis = parseDiagnosisHistory(
        [{uid: 1, date: '2026-12-28', technical: {resultPayload}}],
        1,
    )!
    for (const list of [diagnosis.parameters!, diagnosis.blocks[0]!.defects[0]!.parameters]) {
        expect(list.map((p) => p.name)).toEqual(['Скорость 2 - 5', 'Скорость 2 - 0', 'Скорость 2'])
        expect(list.map((p) => p.source?.targetNo)).toEqual([3, 4, 5])
    }
})

test('Одинаковые номера строк маршрута не подменяют счётчик и ID другой опоры', () => {
    const locator = {
        selectedRouteItemId: 7,
        parameterProcessorName: 'Частота',
        selectedFulcrumNo: 3,
        workingFulcrumId: 'f3',
        selectedTargetNo: 0,
        parameterUseCount: 6,
        runtimeStatus: 'Calculated',
        runtimeValue: 5,
    }
    const resultPayload = {
        legacyStates: [
            {
                diagnosisStateId: 1,
                diagnosisStateName: 'Износ',
                associations: [{locators: [locator]}],
            },
        ],
        states: [
            {
                routeItemId: 7,
                locatorFulcrumNo: 2,
                locatorTargetNo: 0,
                processorName: 'Частота',
                status: 'Calculated',
                value: 1,
            },
        ],
    }
    const diagnosis = parseDiagnosisHistory(
        [{uid: 1, date: '2026-12-28', technical: {resultPayload}}],
        1,
    )!
    expect(diagnosis.parameters![0]?.name).toBe('Частота 2')
    expect(diagnosis.parameters![0]?.source?.fulcrumId).toBeUndefined()
    expect(diagnosis.blocks[0]!.defects[0]!.parameters[0]).toMatchObject({
        value: 5,
        source: {fulcrumId: 'f3'},
    })
})
