import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {diagnosisRepository, parseDiagnosisHistory} from './diagnosis-repository'

const uid = 42
const id = 100
const date = '2026-12-27T12:00:00Z'
const label = {blockId: 'a', originalName: 'Насос', name: 'Компрессор'}
const configurationSnapshot = {
    blocks: [
        {id: 'a', name: 'Насос', order: 2},
        {id: 'b', name: 'Насос', order: 1},
    ],
    fulcrums: [],
    diagnosticStates: ['a', 'b'].map((blockId, order) => ({
        id: 'ds' + blockId,
        order: order + 1,
        blockId,
        fulcrumIds: [],
        configuredStateOffset: order,
    })),
}
const resultPayload = {
    configurationSnapshot,
    legacyStates: [0, 1].map((configuredStateOffset) => ({
        configuredStateOffset,
        diagnosisStateId: configuredStateOffset + 1,
        diagnosisStateName: 'Износ',
        associations: [],
        probability: 80,
    })),
    legacyDiagnosisArchiveStates: [1, 2].map((diagnosisStateId) => ({
        diagnosisStateId,
        diagnosisStateBlockName: 'Насос',
    })),
}

afterEach(() => {
    vi.restoreAllMocks()
})

test('Полная и краткая выдача сохраняют порядок и ID одноимённых блоков при переименовании', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_, read) =>
        read([{uid, id, ts: date, ...resultPayload, diagnosisBlockNames: [label]}]),
    )
    request.mockImplementationOnce(async (_, read) =>
        read([
            {
                uid,
                id,
                ts: date,
                result_payload: resultPayload,
                protocol_metadata: JSON.stringify({diagnosisBlockNames: [label]}),
            },
        ]),
    )
    const latest = await diagnosisRepository.getLatest(uid)
    const exact = await diagnosisRepository.getById(uid, {id, date})
    for (const diagnosis of [latest, exact]) {
        expect(diagnosis?.blocks.map(({id, name}) => [id, name])).toEqual([
            ['b', 'Насос'],
            ['a', 'Компрессор'],
        ])
        expect(diagnosis?.blocks[1]!.defects[0]?.probability).toBe(80)
    }
    expect(configurationSnapshot.blocks[0]!.name).toBe('Насос')
})

test('В старом диагнозе без снимка подпись применяется только к архивному имени блока', () => {
    const archived = {...resultPayload, configurationSnapshot: null}
    function names(blockNames: unknown, payload: unknown = archived) {
        return parseDiagnosisHistory(
            [
                {
                    uid,
                    date,
                    technical: {
                        resultPayload: payload,
                        protocolMetadata: {diagnosisBlockNames: blockNames},
                    },
                },
            ],
            uid,
        )!.blocks.map((b) => b.name)
    }
    expect(names([{...label, legacy: true}])).toEqual(['Компрессор'])
    for (const key of ['blockName', 'BlockName', 'DiagnosisStateBlockName']) {
        const old = {
            ...archived,
            legacyDiagnosisArchiveStates: [1, 2].map((diagnosisStateId) => ({
                diagnosisStateId,
                [key]: 'Насос',
            })),
        }
        expect(names([{...label, legacy: true}], old)).toEqual(['Компрессор'])
    }
    expect(names([label])).toEqual(['Насос'])
    expect(names([{...label, legacy: true, originalName: 'Чужой'}])).toEqual(['Насос'])
    expect(names([{...label, legacy: true, name: '   '}])).toEqual(['Насос'])
    expect(names([{...label, legacy: true}], resultPayload)).toEqual(['Насос', 'Насос'])
    expect(names([{...label, originalName: 'Чужой'}], resultPayload)).toEqual(['Насос', 'Насос'])
})
