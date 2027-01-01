import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react'
import type {PropsWithChildren} from 'react'
import {afterEach, expect, test, vi} from 'vitest'

import {queryKeys} from '@/shared/api'

import {discoverStd500} from '../api/std500-route-acquisition'
import {discoverStd510} from '../api/std510-hub-discovery'
import {useStdUsbDiscovery} from '../hooks/useStdUsbDiscovery'

vi.mock('../api/std500-route-acquisition', () => ({
    discoverStd500: vi.fn<typeof discoverStd500>(),
}))
vi.mock('../api/std510-hub-discovery', () => ({
    discoverStd510: vi.fn<() => Promise<{ready: boolean}>>(async () => ({ready: true})),
}))

afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
})

test.each([
    {device: 'СТД-500', operation: 'приём', mutationKey: queryKeys.dataImport.acquire},
    {device: 'СТД-500', operation: 'передача', mutationKey: queryKeys.dataImport.exchange},
    {device: 'СТД-510', operation: 'приём', mutationKey: queryKeys.dataImport.acquire},
    {device: 'СТД-510', operation: 'передача', mutationKey: queryKeys.dataImport.exchange},
] as const)(
    'проверяет подключение $device при выборе и каждые 15 секунд, кроме времени обмена ($operation)',
    async ({device, mutationKey}) => {
        vi.useFakeTimers()
        vi.mocked(discoverStd500).mockResolvedValue('787')
        const discover = device === 'СТД-500' ? discoverStd500 : discoverStd510
        const client = new QueryClient()
        const {rerender, unmount} = renderHook(
            ({selected}) => useStdUsbDiscovery(device, selected),
            {
                initialProps: {selected: false},
                wrapper: ({children}: PropsWithChildren) => (
                    <QueryClientProvider client={client}>{children}</QueryClientProvider>
                ),
            },
        )
        async function advance(ms: number) {
            await act(() => vi.advanceTimersByTimeAsync(ms))
        }

        expect(discover).not.toHaveBeenCalled()
        rerender({selected: true})
        expect(discover).toHaveBeenCalledTimes(1)
        await advance(14_999)
        expect(discover).toHaveBeenCalledTimes(1)
        await advance(1)
        expect(discover).toHaveBeenCalledTimes(2)

        let resolve!: () => void
        const promise = new Promise<void>((complete) => {
            resolve = complete
        })
        const mutation = client.getMutationCache().build(client, {
            mutationKey,
            mutationFn: () => promise,
        })
        let operation: Promise<void>
        await act(async () => {
            operation = mutation.execute(undefined)
            await vi.advanceTimersByTimeAsync(1)
        })
        await advance(30_000)
        expect(discover).toHaveBeenCalledTimes(2)

        await act(async () => {
            resolve()
            await operation
        })
        await advance(15_010)
        expect(discover).toHaveBeenCalledTimes(4)

        rerender({selected: false})
        await advance(15_001)
        expect(discover).toHaveBeenCalledTimes(4)
        unmount()
        client.clear()
    },
)
