import {renderHook} from '@testing-library/react'
import {expect, test, vi} from 'vitest'

import {readFulcrumSpectra} from '@/features/measurement-selection'

import {useSchemeSpectra} from './useSchemeSpectra'

vi.mock('@/features/measurement-selection', () => ({
    readFulcrumSpectra: vi.fn<typeof readFulcrumSpectra>(),
}))

test('смена объекта без смены даты отменяет предыдущую команду просмотра спектров', () => {
    const read = vi.mocked(readFulcrumSpectra)
    read.mockResolvedValue([])
    const target = {aggregateName: 'Насос', open: vi.fn<() => void>()}
    const date = '2026-12-28T10:00:00.000000Z'
    const {result, rerender} = renderHook(
        (id: string | undefined) => useSchemeSpectra(12, date, id ? target : undefined, id),
        {initialProps: '5' as string | undefined},
    )
    result.current?.(2, false)
    const first = read.mock.calls[0]!
    expect(first[0]).toMatchObject({uid: 12, date, objectId: '5', pointNo: 2, envelope: false})
    rerender('6')
    expect(first[1].aborted).toBe(true)
    result.current?.(2, true)
    const second = read.mock.calls[1]!
    expect(second[0]).toMatchObject({uid: 12, date, objectId: '6', pointNo: 2, envelope: true})
    rerender(undefined)
    expect(second[1].aborted).toBe(true)
    expect(result.current).toBeUndefined()
})
