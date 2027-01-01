import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {diagnosisRepository} from '@/entities/diagnosis'
import {queryKeys} from '@/shared/api'

import {useDiagnosis} from './useDiagnosis'

afterEach(() => vi.restoreAllMocks())

test('каталог получает подтверждённый архивный диагноз, панели сравнения не подменяют его', async () => {
    const client = new QueryClient()
    const first = {id: 46, date: '2026-04-04T00:00:00Z'}
    const second = {...first, id: 47}
    const result = {date: first.date, blocks: [], partial: false}
    vi.spyOn(diagnosisRepository, 'getHistory').mockResolvedValue([first, second])
    vi.spyOn(diagnosisRepository, 'getLatest').mockResolvedValue({...result, runId: 47})
    vi.spyOn(diagnosisRepository, 'getById').mockResolvedValue(result)
    vi.spyOn(diagnosisRepository, 'getVibrationMeasurements').mockResolvedValue([])
    const key = queryKeys.home.displayedDiagnosis(1407)
    const wrapper = ({children}: {children: React.ReactNode}) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const home = renderHook(() => useDiagnosis(1407), {wrapper})
    await waitFor(() => expect(home.result.current.history.data).toHaveLength(2))
    await act(() => home.result.current.editor.select(first))
    expect(client.getQueryState(key)).toBeUndefined()
    await act(() => home.result.current.confirm())
    expect(client.getQueryData(key)).toBe(46)
    const comparison = renderHook(() => useDiagnosis(1407, second), {wrapper})
    expect(client.getQueryData(key)).toBe(46)
    comparison.unmount()
    home.unmount()
    expect(client.getQueryData(key)).toBe(46)
    const latest = renderHook(() => useDiagnosis(1407), {wrapper})
    expect(latest.result.current.selected).toBeNull()
    expect(client.getQueryState(key)).toBeUndefined()
    latest.unmount()
    client.clear()
})
