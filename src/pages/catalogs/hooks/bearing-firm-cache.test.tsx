import {act, renderHook, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import type {CatalogCategory} from '@/entities/catalog'
import {useSessionStore} from '@/entities/session'
import {useBearingCatalogCreation} from '@/features/bearing-editor'
import {useCatalogsTree} from '@/features/catalog-tree'
import {apiIfaces, apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    useSessionStore.getState().clearSession()
})

const firm: CatalogCategory = {
    id: 10,
    catalog_id: 1,
    parent_id: null,
    name: 'Фирма А',
    path: null,
    ciid: null,
    order_index: 0,
    deleted_at: null,
}
const created = {...firm, id: 11, name: 'Новая фирма'}

function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((complete) => {
        resolve = complete
    })
    return {promise, resolve}
}

function mockBearingCatalog(
    readCategories: () => CatalogCategory[] | Promise<CatalogCategory[]>,
    createCategory: () => CatalogCategory | Promise<CatalogCategory> = () => created,
) {
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.iface === apiIfaces.catalog)
            return parse([
                {
                    id: firm.catalog_id,
                    type: 'bearing',
                    name: null,
                    description: null,
                    cid: null,
                    is_editable_by_user: true,
                },
            ])
        if (command.iface === apiIfaces.catalogCategory && command.method === apiMethods.getList)
            return parse(await readCategories())
        if (command.iface === apiIfaces.catalogCategory && command.method === apiMethods.create)
            return parse(await createCategory())
        if (command.iface === apiIfaces.catalogItemBase) return parse([])
        throw new Error(`Неожиданный запрос ${command.iface}.${command.method}`)
    })
}

test('подтверждённая фирма сохраняется после выхода из справочника до появления её ID в списке', async () => {
    let categories = [firm]
    mockBearingCatalog(() => categories)
    const {result, unmount} = renderHook(
        () => ({tree: useCatalogsTree('bearings'), creation: useBearingCatalogCreation()}),
        {wrapper: AppProviders},
    )
    await waitFor(() => expect(result.current.tree.state).toBe('ready'))
    await act(async () => {
        await result.current.creation.mutateAsync({
            name: created.name,
            catalogId: created.catalog_id,
            parentId: created.parent_id,
        })
    })
    await waitFor(() => expect(result.current.tree.showingConfirmedBearingCategories).toBe(true))

    vi.useFakeTimers()
    unmount()
    vi.advanceTimersByTime(6 * 60_000)
    vi.useRealTimers()

    const reopened = renderHook(() => useCatalogsTree('bearings'), {wrapper: AppProviders})
    expect(reopened.result.current.nodes).toContainEqual(
        expect.objectContaining({name: created.name}),
    )

    categories = [...categories, {...created, deleted_at: '2026-11-19T09:00:00.000Z'}]
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.catalogs.categories()}))
    await waitFor(() => expect(reopened.result.current.state).toBe('ready'))
    expect(reopened.result.current.nodes.map(({name}) => name)).toEqual([firm.name])
    expect(queryClient.getQueryData(queryKeys.catalogs.confirmedBearingCategories)).toEqual([])
})

test.each([
    {phase: 'создания фирмы', duringRefresh: false},
    {phase: 'перечитывания списка', duringRefresh: true},
])(
    'смена сессии во время $phase оставляет справочник нового пользователя без изменений',
    async ({duringRefresh}) => {
        const createSent = deferred<void>()
        const createReply = deferred<CatalogCategory>()
        const refreshSent = deferred<void>()
        const refreshReply = deferred<CatalogCategory[]>()
        let waitForRefreshReply = false
        const readCategories = vi.fn<() => CatalogCategory[] | Promise<CatalogCategory[]>>(() => {
            if (!waitForRefreshReply) return [firm]
            waitForRefreshReply = false
            refreshSent.resolve()
            return refreshReply.promise
        })
        mockBearingCatalog(readCategories, () => {
            createSent.resolve()
            return createReply.promise
        })
        const session = useSessionStore.getState()
        session.setSession({user: {id: 7, login: 'first', name: 'Первый'}, token: 'first-token'})
        const old = renderHook(
            () => ({tree: useCatalogsTree('bearings'), creation: useBearingCatalogCreation()}),
            {wrapper: AppProviders},
        )
        await waitFor(() => expect(old.result.current.tree.state).toBe('ready'))
        let pending: Promise<unknown> | undefined
        await act(async () => {
            pending = old.result.current.creation.mutateAsync({
                name: created.name,
                catalogId: created.catalog_id,
                parentId: created.parent_id,
            })
            await createSent.promise
        })
        if (duringRefresh) {
            await act(async () => {
                waitForRefreshReply = true
                createReply.resolve(created)
                await refreshSent.promise
            })
        }

        old.unmount()
        session.clearSession()
        session.setSession({user: {id: 8, login: 'second', name: 'Второй'}, token: 'second-token'})
        const reopened = renderHook(() => useCatalogsTree('bearings'), {wrapper: AppProviders})
        await waitFor(() => expect(reopened.result.current.bearingItems).toEqual([]))
        const reads = readCategories.mock.calls.length
        await act(async () => {
            createReply.resolve(created)
            refreshReply.resolve([firm])
            await pending
        })
        expect(
            queryClient.getQueryData(queryKeys.catalogs.confirmedBearingCategories),
        ).toBeUndefined()
        expect(reopened.result.current.nodes.map(({name}) => name)).toEqual([firm.name])
        expect(readCategories).toHaveBeenCalledTimes(reads)
    },
)
