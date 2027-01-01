import {expect, test} from 'vitest'

import {labelDiagnosisRuns} from './label-diagnosis-runs'

test('различает совпадения до секунды, сохраняет порядок и подписи остальных дат', () => {
    const runs = [
        {id: 14, date: '2026-12-27T00:00:00.800Z'},
        {id: 13, date: '2026-12-27T00:00:00.100Z'},
        {id: 12, date: '2026-12-26T00:00:00Z'},
    ]
    const labels = labelDiagnosisRuns(runs, {duplicateLabel: 'position'})
    expect(labels.map((r) => r.id)).toEqual([14, 13, 12])
    expect(labels.map((r) => r.label.slice(r.dateLabel.length))).toEqual([
        ' · 1 из 2',
        ' · 2 из 2',
        '',
    ])
    expect(labelDiagnosisRuns(runs)[0]?.label).toMatch(/ · № 14$/)
})
