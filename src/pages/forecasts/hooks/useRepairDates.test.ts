import {QueryClientProvider, QueryObserver} from '@tanstack/react-query'
import {renderHook, act} from '@testing-library/react'
import {createElement, type ReactNode} from 'react'
import {expect, test, vi} from 'vitest'

import {diezApi, queryClient, queryKeys} from '@/shared/api'

import {useRepairDraft, useRepairDates} from './useRepairDates'
const source = {
    uid: 8,
    firstDiagnosisDate: '2024-03-01',
    lastRepairDate: '2024-02-13',
    blocks: [
        {blockId: 'a', blockName: 'Электродвигатель', repairDate: '2024-02-13'},
        {blockId: 'b', blockName: 'Насос', repairDate: '2024-02-12'},
    ],
}
test('сохраняет последний выбор без смены блока и не меняет соседнюю дату', () => {
    const {result} = renderHook(() => useRepairDraft(source))
    act(() => result.current.toggleBlocks(true))
    act(() => result.current.choose(new Date(2024, 1, 16)))
    act(() => result.current.selectBlock('b'))
    act(() => result.current.choose(new Date(2024, 1, 17)))
    expect([...result.current.changes]).toEqual([
        ['a', '2024-02-16'],
        ['b', '2024-02-17'],
    ])
    act(() => result.current.toggleBlocks(false))
    expect(result.current.date).toEqual(new Date(2024, 1, 13))
    act(() => result.current.choose(new Date(2024, 1, 29)))
    expect([...result.current.changes.values()]).toEqual(['2024-02-29', '2024-02-29'])
})
test('день перед первым активным диагнозом не подменяет пустые даты отдельных блоков', () => {
    const {result} = renderHook(() =>
        useRepairDraft({
            ...source,
            lastRepairDate: null,
            blocks: source.blocks.map((b) => ({...b, repairDate: null})),
        }),
    )
    expect(result.current.date).toEqual(new Date(2024, 1, 29))
    act(() => result.current.toggleBlocks(true))
    expect(result.current.date).toBeUndefined()
    expect([...result.current.changes.values()]).toEqual([null, null])
})

test('запоздалое чтение при возврате из прогнозов не затирает журнал и дату', async () => {
    const saved = {
        ...source,
        lastRepairDate: '2024-02-15',
        blocks: [{...source.blocks[0], repairDate: '2024-02-15'}, source.blocks[1]],
    }
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse(saved))
    const {result, unmount} = renderHook(() => useRepairDates(8, () => {}), {
        wrapper: ({children}: {children: ReactNode}) =>
            createElement(QueryClientProvider, {client: queryClient}, children),
    })
    let finish!: () => void
    const delayed = new Promise<void>((resolve) => {
        finish = resolve
    })
    const dates = queryKeys.forecasts.blockRepairs(8)
    const journal = queryKeys.journal.list(8, false)
    const read = vi
        .fn<() => Promise<string[]>>()
        .mockImplementationOnce(async () => {
            await delayed
            return []
        })
        .mockResolvedValue(['Ремонт'])
    const stopDates = new QueryObserver(queryClient, {
        queryKey: dates,
        queryFn: async () => {
            await delayed
            return source
        },
    }).subscribe(() => {})
    const stopJournal = new QueryObserver(queryClient, {
        queryKey: journal,
        queryFn: read,
    }).subscribe(() => {})
    try {
        await act(async () => {
            await result.current.save.mutateAsync({source, changes: new Map([['a', '2024-02-15']])})
            finish()
        })
        expect(queryClient.getQueryData(dates)).toEqual(saved)
        expect(queryClient.getQueryData(journal)).toEqual(['Ремонт'])
    } finally {
        finish()
        stopDates()
        stopJournal()
        unmount()
        queryClient.clear()
        request.mockRestore()
    }
})
