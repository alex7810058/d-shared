import {expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {getArchivedDiagnosis} from './archived-diagnosis'

test('архив прогноза сохраняет одноимённые блоки и владельца строки без параметров', async () => {
    const blocks = ['b', 'a'].map((id, i) => ({id, name: 'Насос', order: i + 1}))
    const diagnosticStates = ['b', 'a', 'b'].map((blockId, i) => ({
        blockId,
        id: 'state' + i,
        configuredStateOffset: -10 + i,
        order: i + 1,
        fulcrumIds: [],
    }))
    const states = diagnosticStates
        .map(({configuredStateOffset}, i) => ({
            configuredStateOffset,
            diagnosisStateId: 2,
            diagnosisArchiveOrder: 3 - i,
            diagnosisStateName: 'Дефект ' + i,
            diagnosisStateBlockName: 'Насос',
            associations: [],
        }))
        .reverse()
    const resultPayload = {
        configurationSnapshot: {blocks, diagnosticStates, fulcrums: []},
        legacyStates: states.slice(0, 2),
        legacyDiagnosisArchiveStates: states,
    }
    const request = vi.spyOn(diezApi, 'request')
    try {
        request.mockImplementationOnce(async (_, read) =>
            read([{id: 12, uid: 3, ts: '2026-12-26T00:00:00Z', resultPayload}]),
        )
        const result = await getArchivedDiagnosis(3, 12)
        expect(result.blocks.map((b) => [b.id, b.defects.map((d) => d.name)])).toEqual([
            ['b', ['Дефект 0', 'Дефект 2']],
            ['a', ['Дефект 1']],
        ])
        expect(result.partial).toBe(true)
    } finally {
        request.mockRestore()
    }
})
