import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {trendDefectOptions} from '../utils/trends'
import {getTrendDefects} from './trends-repository'

afterEach(() => {
    vi.restoreAllMocks()
})

test('Переименование сохраняет ряд дефекта и не меняет подпись одноимённого соседа', async () => {
    const state = {
        diagnosisStateName: 'Дисбаланс',
        diagnosisStateBlockName: 'Насос',
        diagnosisStatePointNo: 1,
        strength: 2,
    }
    const before = {...state, diagnosisStateBlockDisplayName: 'Насос Б'}
    const after = {...state, diagnosisStateBlockName: 'Насос Б', strength: 3}
    const request = vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) =>
        read([
            {
                uid: 42,
                id: 1,
                active: true,
                ts: '2026-12-26',
                legacyDiagnosisArchiveStates: [before, state],
            },
            {uid: 42, id: 2, active: true, ts: '2026-12-27', legacyDiagnosisArchiveStates: [after]},
        ]),
    )
    const series = trendDefectOptions(await getTrendDefects(42, '2026-12-26', '2026-12-28'))
    expect(request.mock.calls[0]?.[0].data).toMatchObject({includeBlockDisplayNames: true})
    expect(series.map(({label, points}) => [label, points.map((point) => point.value)])).toEqual([
        ['Дисбаланс — Насос Б, опора 1', [2, 3]],
        ['Дисбаланс — Насос, опора 1', [2]],
    ])
    expect(before.diagnosisStateBlockName).toBe('Насос')
})
