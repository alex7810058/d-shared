import {afterEach, expect, test, vi} from 'vitest'

import {diagnosisRepository, type Diagnosis} from '@/entities/diagnosis'
import {resolveParameterTargets} from '@/entities/diagnosis/utils/diagnosis-targets'
import {diezApi} from '@/shared/api'

import {findParameterActivity, parametersForSelection} from './utils'

const uid = 7
const run = {id: 42, date: '2026-12-27T00:00:00Z'}
const processorName = 'В.Виброскорость'
const original = [1, 2].map((pointNo) => ({
    pointNo,
    archiveOrder: pointNo,
    rowKind: 'Physical',
    name: processorName,
    value: pointNo * 2,
}))
const current = original.map((row) => ({...row, pointNo: 3 - row.pointNo}))
const rows = current.map(({pointNo, archiveOrder}) => ({
    processorName,
    fulcrumId: 'f' + archiveOrder,
    pointNo,
    referenceParameterId: 447,
    targetNo: 0,
    enabled: true,
}))
const payload = {
    legacyDParams: original,
    legacyStates: [
        {
            diagnosisStateName: 'Износ',
            diagnosisStateId: 1,
            associations: [
                {
                    locators: original.map(({pointNo}) => ({
                        selectedRouteItemId: pointNo,
                        selectedFulcrumNo: pointNo,
                        selectedTargetNo: 0,
                        parameterProcessorName: processorName,
                        parameterUseCount: 3,
                    })),
                },
            ],
        },
    ],
    states: original.map(({pointNo, value}) => ({
        processorName,
        locatorFulcrumNo: pointNo,
        locatorTargetNo: 0,
        routeItemId: pointNo,
        status: 'Calculated',
        value,
    })),
}
const target = {kind: 'fulcrum' as const, id: 'f1'}
const selection = {all: true, number: 2, target}

function read(legacyDParams: unknown, configurationSnapshot?: unknown) {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_, parse) =>
        parse([
            {uid, id: run.id, ts: run.date, result_payload: {...payload, configurationSnapshot}},
        ]),
    )
    request.mockImplementationOnce(async (_, parse) => parse([{uid, id: run.id, legacyDParams}]))
    return diagnosisRepository.getById(uid, run)
}

function owners(diagnosis: Diagnosis) {
    return [diagnosis.parameters!, diagnosis.blocks[0]!.defects[0]!.parameters].map((list) =>
        list.map((p) => findParameterActivity(p.source, rows)?.fulcrumId),
    )
}

afterEach(() => {
    vi.restoreAllMocks()
})

test('После обмена номерами оба списка и флажок в дефекте остаются у исходной опоры', async () => {
    const diagnosis = await read(current)
    expect(owners(diagnosis)).toEqual([
        ['f1', 'f2'],
        ['f1', 'f2'],
    ])
    const parameters = resolveParameterTargets(
        diagnosis.parameters!,
        {
            uid,
            blocks: [],
            diagnosticStates: [],
            targetObjects: current.map(({pointNo}) => ({
                pointNo,
                objectOffset: pointNo,
                blockNumber: 1,
                shaftPosition: 0,
                elementNumber: 0,
                targetEntryNo: 3,
                targetNo: 0,
            })),
        },
        [{name: processorName, entry: 3}],
        {
            id: uid,
            name: 'Агрегат',
            deleted_at: null,
            blocks: [],
            shafts: [],
            transmissions: [],
            fulcrums: rows.map(({pointNo, fulcrumId}) => ({number: pointNo, id: fulcrumId})),
        },
    )
    for (const all of [true, false]) {
        const selected = parametersForSelection(parameters, {...selection, all})
        expect(selected).toHaveLength(1)
        expect(selected[0]).toMatchObject({
            value: 2,
            name: 'В.Виброскорость 2 - 3',
            fulcrumNumber: 1,
            source: {pointNo: 2},
        })
    }
    expect(payload.states[0]?.locatorFulcrumNo).toBe(1)
})

test.each([
    ['неоднозначного обмена', current.map((p) => ({...p, pointNo: 2}))],
    ['пропуска исходных строк', []],
    ['подмены исходных строк', current.map((p) => ({...p, archiveOrder: p.archiveOrder + 10}))],
    ['ошибки чтения', [{}]],
])('При наличии %s старый номер не используется для управления чужим ДП', async (_, result) => {
    const diagnosis = await read(result)
    expect(owners(diagnosis)).toEqual([
        [undefined, undefined],
        [undefined, undefined],
    ])
    expect(parametersForSelection(diagnosis.parameters!, selection)).toEqual([])
    expect(diagnosis.blocks[0]!.defects[0]!.parameters.map((p) => p.value)).toEqual([2, 4])
})

test('Снимок привязывает параметры по ID, при повторе номера запрещает выбор по нему', async () => {
    const snapshot = {
        blocks: [{id: 'b', name: 'Блок', order: 1}],
        diagnosticStates: [],
        fulcrums: original.map(({pointNo}) => ({
            id: 'f' + pointNo,
            blockId: 'b',
            order: pointNo,
            pointNo,
        })),
    }
    const valid = await read(null, snapshot)
    expect(owners(valid)).toEqual([
        ['f1', 'f2'],
        ['f1', 'f2'],
    ])
    vi.restoreAllMocks()
    const ambiguous = await read(null, {
        ...snapshot,
        fulcrums: [...snapshot.fulcrums, {...snapshot.fulcrums[0], id: 'f3'}],
    })
    expect(owners(ambiguous)).toEqual([
        [undefined, 'f2'],
        [undefined, 'f2'],
    ])
    expect(parametersForSelection(ambiguous.parameters!, {...selection, number: 1})).toEqual([])
})

test.each([true, false])(
    'Краткая выдача до сверки архива не привязывает номер, резервная выдача %s',
    async (fallback) => {
        const request = vi.spyOn(diezApi, 'request')
        if (fallback) request.mockRejectedValueOnce(new Error('Нет краткой выдачи'))
        request.mockImplementationOnce(async (_, parse) =>
            parse([
                {
                    uid,
                    id: run.id,
                    ts: run.date,
                    date: run.date,
                    legacyStates: payload.legacyStates,
                    legacyDiagnosisArchiveStates: [],
                    technical: {resultPayload: payload},
                },
            ]),
        )
        const latest = await diagnosisRepository.getLatest(uid)
        expect(latest?.runId).toBe(run.id)
        expect(owners(latest!)).toEqual([
            [undefined, undefined],
            [undefined, undefined],
        ])
    },
)
