import {renderHook} from '@testing-library/react'
import {expect, test, vi} from 'vitest'

import type {SpectraEntry} from '@/features/measurement-selection'

import type {SpectrumSeries} from '../model/spectra'
import {useSignalPlotRows} from './useSignalPlotRows'

const queries = vi.hoisted(() => vi.fn<(entries: SpectraEntry[]) => unknown[]>())
vi.mock('./useSpectrumSeries', () => ({useSpectrumOverviewSeries: queries}))

const entry = (index: number): SpectraEntry => ({
    key: String(index),
    uid: 1,
    aggregateName: 'Насос',
    period: {source: 'archive', ts: '2026-01-01T10:00:00Z', objectIdKnown: false, objectId: null},
    source: 'archive',
    recordKind: 'vector',
    recordId: index + 1,
    pointNo: 1,
    sourcePointNo: 1,
    direction: 1,
    devType: 7,
    acsType: 2,
    acsMode: 1,
    units: 2,
    scale: 0,
    upperFreq: 1000,
    lowHigh: 0,
    sourceComment: '',
    value: null,
})

test('сохраняет отдельные временные сетки, ось отсчётов, состояния и цвет каждой записи', () => {
    const entries = Array.from({length: 9}, (_, index) => entry(index))
    const time: SpectrumSeries = {
        axisUnit: 'ms',
        origin: 1.25,
        step: 0.4,
        amplitudes: new Float32Array([0.25, -2]),
    }
    const samples: SpectrumSeries = {
        axisUnit: 'sample',
        origin: 0,
        step: 1,
        amplitudes: new Float32Array([3, 5, 7]),
    }
    const error = Error('ACOUSTIC_RECORD_NOT_FOUND')
    queries.mockReturnValue([
        {data: time, error: null, isPending: false},
        {data: samples, error: null, isPending: false},
        {data: undefined, error, isPending: false},
        {data: undefined, error: null, isPending: true},
        ...Array.from({length: 5}, () => ({data: null, error: null, isPending: false})),
    ])
    const {result} = renderHook(() => useSignalPlotRows(entries))
    expect(queries).toHaveBeenCalledWith(entries)
    expect(result.current).toHaveLength(9)
    expect(result.current[0]).toMatchObject({
        entry: entries[0],
        data: time,
        isPending: false,
        error: null,
    })
    expect(result.current[0]?.data).toBe(time)
    expect(result.current[1]?.data).toBe(samples)
    expect(result.current[1]?.data?.amplitudes).toBe(samples.amplitudes)
    expect(result.current[2]).toMatchObject({
        entry: entries[2],
        data: undefined,
        error,
        isPending: false,
    })
    expect(result.current[3]).toMatchObject({
        entry: entries[3],
        data: undefined,
        error: null,
        isPending: true,
    })
    expect(result.current[4]?.data).toBeNull()
    expect(result.current[0]?.color).not.toBe(result.current[1]?.color)
    expect(result.current[8]?.color).toBe(result.current[0]?.color)
})
