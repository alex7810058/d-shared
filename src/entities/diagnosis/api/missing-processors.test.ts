import {expect, test, vi} from 'vitest'

import {diagnosisRepository, parseDiagnosisHistory} from './diagnosis-repository'

vi.mock('@/shared/api', () => ({
    apiIfaces: {hub: 'hub'},
    apiMethods: {queryDiagnosticRuns: 'queryDiagnosticRuns'},
    diezApi: {
        request: async (_query: unknown, parse: (data: unknown) => unknown) =>
            parse([
                {
                    id: 21,
                    uid: 2,
                    ts: '2026-12-17T00:00:00Z',
                    legacyStates: [],
                    legacyDiagnosisArchiveStates: [],
                    missingProcessors: [
                        {name: 'Дисбаланс', blockName: 'Вал', processorSourceId: 23},
                    ],
                },
            ]),
    },
}))

test('краткая выдача последнего диагноза сразу показывает отключённое ДС', async () => {
    const result = await diagnosisRepository.getLatest(2)
    expect(result?.runId).toBe(21)
    expect(result?.blocks[0]?.defects[0]).toMatchObject({name: 'Дисбаланс', disabled: true})
    expect(result?.information?.[0]?.params).toEqual(['Дисбаланс'])
})

test('отключённое ДС и причина остаются только у того диагноза, где отсутствовало правило', () => {
    const parse = (missing?: unknown) =>
        parseDiagnosisHistory(
            [
                {
                    uid: 2,
                    date: '2026-12-17T00:00:00Z',
                    technical: {
                        resultPayload: {
                            states: [],
                            legacyStates: [],
                            missingProcessors: missing,
                        },
                    },
                },
            ],
            2,
        )
    const result = parse([{name: 'Насос 2', blockName: 'Цех', processorSourceId: 29}])
    expect(result?.blocks[0]?.defects[0]).toMatchObject({
        name: 'Насос 2',
        disabled: true,
        probability: null,
        strength: null,
    })
    expect(result?.information?.[0]?.params).toContain('Насос 2')
    expect(parse()?.blocks).toHaveLength(0)
})
