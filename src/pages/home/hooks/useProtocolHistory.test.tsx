import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render, renderHook, waitFor} from '@testing-library/react'
import type {ReactNode} from 'react'
import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi, queryKeys} from '@/shared/api'
import {Tabs, TabsContent} from '@/shared/ui/tabs'
import {useDiagnosisComparison} from '@/widgets/home-diagnoses'
import {useDiagnosis} from '@/widgets/home-diagnoses/hooks/useDiagnosis'

import {useProtocol} from './useProtocol'

afterEach(() => vi.restoreAllMocks())

function archive(cachedRow = true) {
    const uid = 12
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    const queryKey = queryKeys.home.diagnosisHistory(uid)
    const cached = [{id: 1, uid, date: '2026-04-08T10:22:10Z', active: true}]
    if (cachedRow) client.setQueryData(queryKey, cached)
    const wrapper = ({children}: {children: ReactNode}) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const comparison = renderHook(() => useDiagnosisComparison(uid), {wrapper})
    let release!: () => void
    const waiting = new Promise<void>((resolve) => {
        release = resolve
    })
    const sizes: number[] = []
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method, data}, parse) => {
        if (method === apiMethods.queryDiagnosticRuns) return parse([])
        if (method === apiMethods.getVibrationMeasurements) return parse({uid, measurements: []})
        if (method !== apiMethods.getDiagnosisHistory) throw new Error('Неожиданный запрос')
        const {afterRunId, limit} = data as {afterRunId?: number; limit: number}
        const first = (afterRunId ?? 1201) - 1
        const length = Math.min(limit, first)
        sizes.push(length)
        await waiting
        return parse(Array.from({length}, (_, index) => ({...cached[0], id: first - index})))
    })
    async function finish() {
        await act(async () => {
            release()
            await waiting
        })
        await waitFor(() => expect(client.getQueryState(queryKey)?.fetchStatus).toBe('idle'))
    }
    return {client, queryKey, sizes, uid, comparison, wrapper, finish}
}

test.each([false, true])('При закрытии протокола сравнение открыто — %s', async (open) => {
    const {client, queryKey, sizes, uid, comparison, wrapper, finish} = archive()
    const protocol = renderHook(() => useProtocol(uid), {wrapper})
    await waitFor(() => expect(sizes).toEqual([500]))
    if (open) act(() => comparison.result.current.setOpen(true))
    protocol.unmount()
    await finish()
    expect(sizes).toEqual(open ? [500, 500, 200] : [500])
    expect(client.getQueryData(queryKey)).toHaveLength(open ? 1200 : 1)
})

function Protocol({uid}: {uid: number}) {
    useProtocol(uid)
    return null
}

function Diagnoses({uid}: {uid: number}) {
    useDiagnosis(uid)
    return null
}

function ArchiveTabs({uid, tab}: {uid: number; tab: string}) {
    return (
        <Tabs value={tab}>
            <TabsContent value="diagnoses">
                <Diagnoses uid={uid} />
            </TabsContent>
            <TabsContent value="protocol">
                <Protocol uid={uid} />
            </TabsContent>
        </Tabs>
    )
}

test.each([false, true])(
    'Переход из протокола в диагнозы сохраняет общее чтение, кэш заполнен — %s',
    async (cached) => {
        const {client, queryKey, sizes, uid, wrapper, finish} = archive(cached)
        const view = render(<ArchiveTabs uid={uid} tab="protocol" />, {wrapper})
        await waitFor(() => expect(sizes).toEqual([500]))
        view.rerender(<ArchiveTabs uid={uid} tab="diagnoses" />)
        await finish()
        expect(sizes).toEqual([500, 500, 200])
        expect(client.getQueryData(queryKey)).toHaveLength(1200)
    },
)

test.each(['diagnoses', 'comparison'])(
    'После ухода из протокола прекращается чтение, которое начал %s',
    async (tab) => {
        const {client, queryKey, sizes, uid, comparison, wrapper, finish} = archive(false)
        const view = render(<ArchiveTabs uid={uid} tab={tab} />, {wrapper})
        if (tab === 'comparison') act(() => comparison.result.current.setOpen(true))
        await waitFor(() => expect(sizes).toEqual([500]))
        view.rerender(<ArchiveTabs uid={uid} tab="protocol" />)
        if (tab === 'comparison') act(() => comparison.result.current.setOpen(false))
        view.unmount()
        await finish()
        expect(sizes).toEqual([500])
        expect(client.getQueryData(queryKey)).toBeUndefined()
    },
)
