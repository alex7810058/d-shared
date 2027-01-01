import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import type {ReactNode} from 'react'
import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi, schemeImagesQuery} from '@/entities/aggregate'

import {useSchemeImages} from '../hooks/useSchemeImages'

afterEach(() => vi.restoreAllMocks())

function mount(client = new QueryClient()) {
    return renderHook(() => useSchemeImages(12), {
        wrapper: ({children}: {children: ReactNode}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
}

test('редактор сразу получает изображения из запроса, общего с диагнозами', async () => {
    const client = new QueryClient()
    const load = vi
        .spyOn(schemeImagesApi, 'load')
        .mockResolvedValue({functional: 'f', cinematic: 'c'})
    await client.fetchQuery(schemeImagesQuery(12))
    const {result} = mount(client)
    expect(result.current.status).toBe('ready')
    expect(result.current.images).toEqual({functional: 'f', cinematic: 'c'})
    await act(async () => {})
    expect(load).toHaveBeenCalledTimes(1)
})

test('загрузка, отмена и перечитывание работают с раздельными схемами', async () => {
    const load = vi
        .spyOn(schemeImagesApi, 'load')
        .mockResolvedValue({functional: 'f', cinematic: 'c'})
    const {result} = mount()
    await waitFor(() => expect(result.current.status).toBe('ready'))
    act(() => result.current.set('functional', 'changed'))
    expect(result.current.dirty).toBe(true)
    expect(result.current.images).toEqual({functional: 'changed', cinematic: 'c'})
    act(() => result.current.cancel())
    expect(result.current.images.functional).toBe('f')
    load.mockResolvedValue({functional: 'new', cinematic: ''})
    await act(async () => result.current.reload())
    expect(result.current.images.functional).toBe('new')
    expect(result.current.dirty).toBe(false)
})

test('поздний ответ повторной загрузки не перезаписывает новый ответ', async () => {
    let first!: (value: {functional: string; cinematic: string}) => void
    let second!: (value: {functional: string; cinematic: string}) => void
    const load = vi
        .spyOn(schemeImagesApi, 'load')
        .mockResolvedValue({functional: '', cinematic: ''})
    const {result} = mount()
    await waitFor(() => expect(result.current.status).toBe('ready'))
    load.mockImplementationOnce(
        () =>
            new Promise((resolve) => {
                first = resolve
            }),
    ).mockImplementationOnce(
        () =>
            new Promise((resolve) => {
                second = resolve
            }),
    )
    let a!: Promise<void>, b!: Promise<void>
    act(() => {
        a = result.current.reload()
        b = result.current.reload()
    })
    await act(async () => {
        second({functional: 'new', cinematic: ''})
        await b
    })
    await act(async () => {
        first({functional: 'old', cinematic: ''})
        await a
    })
    expect(result.current.images.functional).toBe('new')
})
