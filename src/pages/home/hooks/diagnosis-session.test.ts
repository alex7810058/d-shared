import {expect, test, vi} from 'vitest'

import {getDiagnosisLaunchResult} from '../api/diagnosis-launch-control'
import {restorePreviousDiagnosis} from './diagnosis-session'

vi.mock('../api/diagnosis-launch-control')

test('при новом запуске оператор видит сбой подбора работ уже записанного диагноза', async () => {
    const key = {
        uid: 8,
        diagnosticRouteId: 7001,
        date: '2019-08-03T13:35:01.000Z',
        progressId: '32c768f2-caf4-4d7e-b1d7-78327fbe059e',
    }
    vi.mocked(getDiagnosisLaunchResult).mockResolvedValueOnce({
        id: 21,
        date: key.date,
        repairJobsUnavailable: true,
    })
    const warn = vi.fn<(text: string) => void>()
    const result = await restorePreviousDiagnosis(
        key,
        new AbortController().signal,
        vi.fn(),
        true,
        warn,
    )
    expect(result).toBeNull()
    expect(warn).toHaveBeenCalledWith(
        'Предыдущий диагноз сохранён, но обновить список работ для наряда не удалось',
    )
})
