import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import type {ReactNode} from 'react'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {bearingRepository} from '../api/bearing-repository'
import {useBearingForm} from '../hooks/useBearingForm'
import {emptyBearing, toDto} from '../model/mappers'

const mocks = vi.hoisted(() => ({
    create: vi.fn<typeof bearingRepository.create>(),
    update: vi.fn<typeof bearingRepository.update>(),
    softDelete: vi.fn<typeof bearingRepository.softDelete>(),
}))

vi.mock('../api/bearing-repository', () => ({
    bearingRepository: {
        create: mocks.create,
        update: mocks.update,
        softDelete: mocks.softDelete,
    },
}))

afterEach(() => {
    vi.restoreAllMocks()
    vi.resetAllMocks()
    useSessionStore.setState({sessionId: null})
})

function wrapper(qc: QueryClient) {
    return ({children}: {children: ReactNode}) => (
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    )
}

test('create обновляет списки только затронутого каталога', async () => {
    mocks.create.mockResolvedValue({id: 42})
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'invalidateQueries')
    qc.setQueryData(queryKeys.catalogs.itemBases(1), [])
    qc.setQueryData(queryKeys.catalogs.itemsByCatalogs([1, 2]), [])
    qc.setQueryData(queryKeys.catalogs.itemsByCatalogs([2]), [])
    const {result} = renderHook(() => useBearingForm(), {wrapper: wrapper(qc)})

    await act(async () => {
        await result.current.create.mutateAsync(
            toDto({...emptyBearing(), name: '6205'}, 1, 10, {userDefined: true}),
        )
    })

    await waitFor(() =>
        expect(spy).toHaveBeenCalledWith({queryKey: queryKeys.catalogs.itemBases(1)}),
    )
    expect(qc.getQueryState(queryKeys.catalogs.itemBases(1))?.isInvalidated).toBe(true)
    expect(qc.getQueryState(queryKeys.catalogs.itemsByCatalogs([1, 2]))?.isInvalidated).toBe(true)
    expect(qc.getQueryState(queryKeys.catalogs.itemsByCatalogs([2]))?.isInvalidated).toBe(false)
    expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({name: '6205', catalog_id: 1, parent_id: 10}),
    )
})

test('ответ создания не подменяет незагруженный список одной моделью', async () => {
    const item = {
        id: 42,
        name: '6205',
        catalog_id: 1,
        parent_id: 10,
        details: {kind: 'rolling'},
        path: null,
        order_index: 0,
        deleted_at: null,
    }
    mocks.create.mockResolvedValue({id: item.id, item})
    const qc = new QueryClient()
    const {result} = renderHook(() => useBearingForm(), {wrapper: wrapper(qc)})

    await act(async () => {
        await result.current.create.mutateAsync(
            toDto({...emptyBearing(), name: item.name}, 1, 10, {userDefined: true}),
        )
    })

    expect(qc.getQueryData(queryKeys.catalogs.itemBases(1))).toBeUndefined()
})

test('при смене сессии поздний ответ обновления не меняет кэш следующего оператора', async () => {
    const qc = new QueryClient()
    const original = {
        id: 20,
        catalog_id: 1,
        parent_id: 10,
        name: 'Б',
        details: null,
        path: null,
        order_index: 0,
        deleted_at: null,
    }
    const key = queryKeys.catalogs.itemBases(1)
    useSessionStore.setState({sessionId: Symbol()})
    mocks.update.mockImplementation(async () => {
        useSessionStore.setState({sessionId: Symbol()})
        qc.setQueryData(key, [original])
        return {...original, name: 'Ответ прежнему оператору'}
    })
    const {result} = renderHook(() => useBearingForm(), {wrapper: wrapper(qc)})
    await act(async () => {
        await result.current.update.mutateAsync({
            original,
            dto: toDto({...emptyBearing(), name: 'x'}, 1, 10, {userDefined: true}),
        })
    })
    expect(qc.getQueryData(key)).toEqual([original])
})

test('ошибка обновления списка после конфликта не показывается следующему оператору', async () => {
    const qc = new QueryClient()
    const error = vi.spyOn(toast, 'error')
    useSessionStore.setState({sessionId: Symbol()})
    mocks.update.mockRejectedValue(new Error('CATALOG_ITEM_STALE'))
    const refresh = vi.spyOn(qc, 'invalidateQueries').mockImplementation(async () => {
        useSessionStore.setState({sessionId: Symbol()})
        throw new Error('Список временно недоступен')
    })
    const {result} = renderHook(() => useBearingForm(1), {wrapper: wrapper(qc)})
    await act(async () => {
        const dto = toDto({...emptyBearing(), name: 'Б'}, 1, 10, {userDefined: true})
        await expect(
            result.current.update.mutateAsync({
                original: {...dto, id: 20, path: null, order_index: 0, deleted_at: null},
                dto,
            }),
        ).rejects.toThrow('CATALOG_ITEM_STALE')
        await result.current.refreshAfterConflict()
    })
    expect(refresh).toHaveBeenCalledOnce()
    expect(error).not.toHaveBeenCalled()
})

test('update и remove не трогают кеш при ошибке', async () => {
    mocks.update.mockRejectedValue(new Error('boom'))
    mocks.softDelete.mockRejectedValue(new Error('boom'))
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'invalidateQueries')
    const {result} = renderHook(() => useBearingForm(), {wrapper: wrapper(qc)})

    await act(async () => {
        await expect(
            result.current.update.mutateAsync({
                original: {
                    id: 20,
                    catalog_id: 1,
                    parent_id: 10,
                    name: 'Б',
                    details: null,
                    path: null,
                    order_index: 0,
                    deleted_at: null,
                },
                dto: toDto({...emptyBearing(), name: 'x'}, 1, 10, {userDefined: true}),
            }),
        ).rejects.toThrow('boom')
    })
    await act(async () => {
        await expect(result.current.remove.mutateAsync({id: 20, catalogId: 1})).rejects.toThrow(
            'boom',
        )
    })

    expect(spy).not.toHaveBeenCalled()
})
