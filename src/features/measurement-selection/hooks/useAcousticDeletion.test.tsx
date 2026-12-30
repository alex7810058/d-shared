import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import type {ReactNode, SetStateAction} from 'react'
import {expect, test, vi} from 'vitest'

import {queryKeys} from '@/shared/api'

import type {SpectraEntry} from '../model/spectra'
import {useAcousticDeletion, type AcousticDeleteDraft} from './useAcousticDeletion'

const api = vi.hoisted(() => ({
    getAcousticDeleteCapabilities: vi.fn<() => Promise<{dates: boolean; records: boolean}>>(),
    applyAcousticDelete: vi.fn<() => Promise<unknown>>(),
    previewAcousticDelete: vi.fn<() => Promise<unknown>>(),
}))
vi.mock('../api/acoustic-delete-repository', () => api)

test.each(['success', 'timeout'])(
    'после %s обновляется только затронутый агрегат в обоих источниках',
    async (outcome) => {
        const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
        api.getAcousticDeleteCapabilities.mockResolvedValue({records: true, dates: true})
        if (outcome === 'success') api.applyAcousticDelete.mockResolvedValue({})
        else api.applyAcousticDelete.mockRejectedValue(Error('timeout'))
        client.setQueryData(queryKeys.home.acousticSeries('unit-a', 'savedMeasurements', 1), {
            value: 1,
        })
        client.setQueryData(queryKeys.home.acousticSeries(1, 'archive', 3), {value: 1})
        client.setQueryData(queryKeys.home.acousticSeries(2, 'archive', 4), {value: 2})
        let entries = [
            {uid: 1, source: 'savedMeasurements'},
            {uid: 1, source: 'archive'},
            {uid: 2, source: 'archive'},
        ] as SpectraEntry[]
        const setEntries = (update: SetStateAction<SpectraEntry[]>) => {
            entries = typeof update === 'function' ? update(entries) : update
        }
        const wrapper = ({children}: {children: ReactNode}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        )
        const {result} = renderHook(
            () => useAcousticDeletion(1, 'unit-a', 'savedMeasurements', [], [], setEntries),
            {wrapper},
        )
        await waitFor(() => expect(result.current.records.ready).toBe(true))
        const draft: AcousticDeleteDraft = {
            selection: {
                scope: 'records',
                records: [{source: 'savedMeasurements', recordKind: 'vector', recordId: 1}],
            },
            plan: {
                contractVersion: 1,
                uid: 1,
                planSha256: 'A'.repeat(64),
                records: [{source: 'savedMeasurements', recordKind: 'vector', recordId: 1}],
                databaseWritePerformed: false,
            },
        }
        let status: PromiseSettledResult<void>[] = []
        await act(async () => {
            status = await Promise.allSettled([result.current.records.apply(draft)])
        })
        expect(status[0]?.status).toBe(outcome === 'success' ? 'fulfilled' : 'rejected')
        expect(entries.map(({uid}) => uid)).toEqual([2])
        expect(
            client.getQueryData(queryKeys.home.acousticSeries('unit-a', 'savedMeasurements', 1)),
        ).toBeUndefined()
        expect(client.getQueryData(queryKeys.home.acousticSeries(1, 'archive', 3))).toBeUndefined()
        expect(client.getQueryData(queryKeys.home.acousticSeries(2, 'archive', 4))).toEqual({
            value: 2,
        })
    },
)

test('отказ проверки возможностей до отправки сохраняет графики', async () => {
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    api.getAcousticDeleteCapabilities.mockResolvedValue({records: true, dates: true})
    api.applyAcousticDelete.mockClear()
    client.setQueryData(queryKeys.home.acousticSeries(1, 'archive', 3), {value: 1})
    let entries = [{uid: 1, source: 'archive'}] as SpectraEntry[]
    const setEntries = (update: SetStateAction<SpectraEntry[]>) => {
        entries = typeof update === 'function' ? update(entries) : update
    }
    const wrapper = ({children}: {children: ReactNode}) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const {result} = renderHook(
        () => useAcousticDeletion(1, 'unit-a', 'savedMeasurements', [], [], setEntries),
        {wrapper},
    )
    await waitFor(() => expect(result.current.records.ready).toBe(true))
    api.getAcousticDeleteCapabilities.mockResolvedValue({records: false, dates: false})
    const draft: AcousticDeleteDraft = {
        selection: {
            scope: 'records',
            records: [{source: 'savedMeasurements', recordKind: 'vector', recordId: 1}],
        },
        plan: {
            contractVersion: 1,
            uid: 1,
            planSha256: 'A'.repeat(64),
            records: [{source: 'savedMeasurements', recordKind: 'vector', recordId: 1}],
            databaseWritePerformed: false,
        },
    }
    await act(async () => {
        await expect(result.current.records.apply(draft)).rejects.toThrow('Удаление недоступно')
    })
    expect(api.applyAcousticDelete).not.toHaveBeenCalled()
    expect(entries).toHaveLength(1)
    expect(client.getQueryData(queryKeys.home.acousticSeries(1, 'archive', 3))).toEqual({value: 1})
})
