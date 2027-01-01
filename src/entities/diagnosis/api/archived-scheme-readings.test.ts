import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi, RequestContextChangedError} from '@/shared/api'

import type {Diagnosis} from '../model/diagnosis'
import {archivedSchemeReadings} from './archived-scheme-readings'
import {diagnosisRepository} from './diagnosis-repository'

const diagnosis: Diagnosis = {
    date: '2026-12-28T00:00:00Z',
    blocks: [],
    partial: false,
    spinFrequencies: {1: 23.1, 2: 24.7},
    vibrations: [
        {fulcrumNumber: 1, direction: 'В', value: 7.8},
        {fulcrumNumber: 2, direction: 'О', value: 6.5},
    ],
}
const original = [
    {archiveOrder: 1, rowKind: 'SpinFreq', pointNo: 1, name: 'SpinFreq', value: 23.1},
    {archiveOrder: 2, rowKind: 'SpinFreq', pointNo: 2, name: 'SpinFreq', value: 24.7},
    {archiveOrder: 3, rowKind: 'Physical', pointNo: 1, name: 'В.Виброскорость', value: 7.8},
]

function reply(legacyDParams: unknown) {
    return vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, read) => read([{id: '74', uid: 7, legacyDParams}]))
}
afterEach(() => {
    vi.restoreAllMocks()
})

test('Открытие старого диагноза переносит частоту и скорость, сохраняя исходные строки расчёта', async () => {
    const result = {
        legacyStates: [],
        legacyDParams: [original[0]],
        states: [
            {
                processorName: 'В.Виброскорость',
                locatorFulcrumNo: 1,
                locatorTargetNo: 0,
                status: 'Calculated',
                value: 7.8,
            },
        ],
    }
    const request = reply([{...original[0], pointNo: 9}])
    request.mockImplementationOnce(async (_, read) =>
        read([{uid: 7, id: 74, ts: diagnosis.date, result_payload: result}]),
    )
    const data = await diagnosisRepository.getById(7, {id: 74, date: diagnosis.date})
    expect(data.spinFrequencies).toEqual({9: 23.1})
    expect(data.vibrations).toEqual([{fulcrumNumber: 9, direction: 'В', value: 7.8}])
    expect(data.parameters?.[0]?.fulcrumNumber).toBe(1)
    expect(result.states[0]?.locatorFulcrumNo).toBe(1)
    expect(request).toHaveBeenCalledTimes(2)
})

test('Дублированный номер строки и подмена значения не переносят измерения на чужую опору', async () => {
    reply([
        {...original[0], pointNo: 8},
        {...original[0], pointNo: 7},
        {...original[1], pointNo: 9, value: 13},
    ])
    const data = await archivedSchemeReadings(7, 74, diagnosis, {legacyDParams: original})
    expect(data.spinFrequencies).toEqual({})
    expect(data.vibrations).toEqual([])
})

test('Меняет номера обеих опор одновременно. У номера и имени ДП в истории могут быть новые значения', async () => {
    const request = reply([
        {...original[2], pointNo: 2, name: 'Переименованный', originalName: 'В.Виброскорость'},
        {...original[0], pointNo: 2},
        {...original[1], pointNo: 1},
    ])
    const updated = await archivedSchemeReadings(7, 74, diagnosis, {legacyDParams: original})
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.hub,
            method: apiMethods.queryDiagnosticRuns,
            data: {
                uid: 7,
                runId: 74,
                summaryOnly: true,
                includeDParams: true,
                includeStates: false,
                includeCalculationTrace: false,
            },
        },
        expect.any(Function),
    )
    expect(updated.spinFrequencies).toEqual({1: 24.7, 2: 23.1})
    expect(updated.vibrations).toEqual([
        {fulcrumNumber: 2, direction: 'В', value: 7.8},
        {fulcrumNumber: 1, direction: 'О', value: 6.5},
    ])
    expect(updated.blocks).toBe(diagnosis.blocks)
    expect(diagnosis.spinFrequencies).toEqual({1: 23.1, 2: 24.7})
})

test('Несогласованный перенос и конфликт владельцев исключают только спорные опоры', async () => {
    const safe = {archiveOrder: 4, rowKind: 'SpinFreq', pointNo: 3, name: 'SpinFreq', value: 17}
    reply([
        {...original[0], pointNo: 4},
        {...original[1], pointNo: 4},
        {...original[2], pointNo: 8},
        {...safe, pointNo: 9},
    ])
    const data = await archivedSchemeReadings(
        7,
        74,
        {
            ...diagnosis,
            spinFrequencies: {...diagnosis.spinFrequencies, 3: 17},
        },
        {legacyDParams: [...original, safe]},
    )
    expect(data.spinFrequencies).toEqual({9: 17})
    expect(data.vibrations).toEqual([])
})

test('Читает старые имена полей и переносит все направления опоры по единственной подтверждённой строке', async () => {
    reply([{...original[0], pointNo: 9}])
    const data = await archivedSchemeReadings(7, 74, diagnosis, {
        LegacyDParams: [
            {ArchiveOrder: 1, RowKind: 'SpinFreq', Name: 'SpinFreq', PointNo: 1, Value: 23.1},
        ],
    })
    expect(data.spinFrequencies).toEqual({9: 23.1, 2: 24.7})
    expect(data.vibrations?.map((v) => v.fulcrumNumber)).toEqual([9, 2])
})

test('При отсутствии исходных строк читает действующие номера напрямую из архива ДП', async () => {
    reply([
        {...original[0], pointNo: 12},
        {...original[1], pointNo: 15},
        {...original[2], pointNo: 12, name: 'R1.Виброскорость'},
        {
            archiveOrder: 4,
            rowKind: 'Physical',
            pointNo: 15,
            name: 'R2.Виброскорость',
            value: 6.5,
        },
        {archiveOrder: 5, rowKind: 'SlideFreq', pointNo: 12, name: 'SlideFreq', value: 0.1},
    ])
    const data = await archivedSchemeReadings(7, 74, diagnosis, null)
    expect(data.spinFrequencies).toEqual({12: 23.1, 15: 24.7})
    expect(data.vibrations).toEqual([
        {fulcrumNumber: 12, direction: 'В', value: 7.8},
        {fulcrumNumber: 15, direction: 'Г', value: 6.5},
    ])
})

test('Не запрашивает ДП при наличии снимка. Без строк архива оставляет исходные данные', async () => {
    const request = reply(null)
    const modern = {...diagnosis, fulcrums: [{id: 'f', blockId: 'b', pointNo: 1, order: 1}]}
    expect(await archivedSchemeReadings(7, 74, modern, null)).toBe(modern)
    expect(request).not.toHaveBeenCalled()
    expect(await archivedSchemeReadings(7, 74, diagnosis, null)).toBe(diagnosis)
})

test('Учитывает ДП, дописанные после импорта, и не смешивает их с прежними показаниями', async () => {
    reply([
        {...original[0], pointNo: 12},
        {...original[2], pointNo: 0},
    ])
    for (const input of [diagnosis, {...diagnosis, spinFrequencies: {}, vibrations: []}]) {
        expect(await archivedSchemeReadings(7, 74, input, null)).toMatchObject({
            spinFrequencies: {12: 23.1},
            vibrations: [],
        })
    }
})

test('При недоступной или чужой записи сохраняет диагноз без неподтверждённых показаний', async () => {
    const request = reply([{}])
    request.mockRejectedValueOnce(new Error('Ошибка чтения'))
    request.mockImplementationOnce(async (_, read) =>
        read([{id: 4, uid: 7, legacyDParams: original}]),
    )
    for (let i = 0; i < 3; i++) {
        const data = await archivedSchemeReadings(7, 74, diagnosis, null)
        expect(data).toMatchObject({
            partial: true,
            schemeReadingsUnavailable: true,
            spinFrequencies: {},
            vibrations: [],
        })
        expect(data.blocks).toBe(diagnosis.blocks)
    }
    request.mockRejectedValueOnce(new RequestContextChangedError())
    await expect(archivedSchemeReadings(7, 74, diagnosis, null)).rejects.toBeInstanceOf(
        RequestContextChangedError,
    )
})
